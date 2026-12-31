import AppKit
import WebKit

/// The window, the menus and the bridge the game talks to.
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    private let options: Options
    private let store: Store
    /// Creator mode's castles, apart from the game's own save.
    private let bench: Store
    private let updater: Updater
    private var window: NSWindow!
    private var web: WKWebView!
    private var activity: NSObjectProtocol?
    private var flushed = false

    init(options: Options) {
        self.options = options
        store = Store(folder: options.dataDir)
        bench = Store(folder: options.dataDir, name: "creator")
        updater = Updater(feed: options.updateFeed)
    }

    // MARK: Launch

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Keeps the heartbeat of an online match alive while the window is hidden.
        activity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "Game in progress")

        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(GameFiles(root: options.webRoot), forURLScheme: GameFiles.scheme)
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "bridge")

        if options.selfTest != nil || options.tour != nil { configuration.userContentController.addUserScript(Self.quietScript) }
        if options.tour != nil { configuration.userContentController.addUserScript(Self.tourScript) }

        let frame = NSRect(x: 0, y: 0, width: 1280, height: 820)
        web = WKWebView(frame: frame, configuration: configuration)
        web.navigationDelegate = self
        web.underPageBackgroundColor = NSColor(red: 0.08, green: 0.06, blue: 0.16, alpha: 1)
        if options.devMode, #available(macOS 13.3, *) { web.isInspectable = true }

        window = NSWindow(contentRect: frame, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Rumblekeep"
        window.backgroundColor = NSColor(red: 0.08, green: 0.06, blue: 0.16, alpha: 1)
        window.contentMinSize = NSSize(width: 1040, height: 680)
        window.collectionBehavior = [.fullScreenPrimary]
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.contentView = web
        window.center()
        // Test runs must not move or resize the window the player left behind.
        if options.selfTest == nil && options.tour == nil { window.setFrameAutosaveName("main") }
        if let size = options.size { window.setContentSize(size) }

        NSApp.mainMenu = makeMenu()
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        NSApp.activate(ignoringOtherApps: true)
        // A buried window draws nothing and receives no mouse, so test runs stay on top.
        if options.selfTest != nil || options.tour != nil {
            window.level = .floating
            window.orderFrontRegardless()
        }
        web.load(URLRequest(url: GameFiles.start))

        if options.selfUpdate { rehearseUpdate() }
    }

    // MARK: Menus

    private func item(_ title: String, _ action: Selector?, _ key: String = "", _ modifiers: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
        let entry = NSMenuItem(title: title, action: action, keyEquivalent: key)
        entry.keyEquivalentModifierMask = modifiers
        entry.target = target
        return entry
    }

    private func makeMenu() -> NSMenu {
        let bar = NSMenu()
        func submenu(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let holder = NSMenuItem()
            let menu = NSMenu(title: title)
            items.forEach(menu.addItem)
            holder.submenu = menu
            bar.addItem(holder)
            return menu
        }

        _ = submenu("Rumblekeep", [
            item("About Rumblekeep", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            item("Check for Updates…", #selector(openUpdates), target: self),
            .separator(),
            item("Settings…", #selector(openSettings), ",", target: self),
            .separator(),
            item("Hide Rumblekeep", #selector(NSApplication.hide(_:)), "h"),
            item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            .separator(),
            item("Quit Rumblekeep", #selector(NSApplication.terminate(_:)), "q"),
        ])
        // Without an Edit menu, copy and paste of room codes would not work.
        _ = submenu("Edit", [
            item("Undo", Selector(("undo:")), "z"),
            item("Redo", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"),
            item("Copy", #selector(NSText.copy(_:)), "c"),
            item("Paste", #selector(NSText.paste(_:)), "v"),
            item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])
        _ = submenu("View", [
            item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        NSApp.windowsMenu = submenu("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:))),
            item("Close", #selector(NSWindow.performClose(_:)), "w"),
        ])
        return bar
    }

    @objc private func openUpdates() {
        web.evaluateJavaScript("window.__openUpdates && window.__openUpdates(); void 0")
    }

    @objc private func openSettings() {
        web.evaluateJavaScript("window.__openSettings && window.__openSettings(); void 0")
    }

    // MARK: Closing: the game gets a moment to write its save

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if flushed { return .terminateNow }
        flushSave { sender.reply(toApplicationShouldTerminate: true) }
        return .terminateLater
    }

    /// Asks the game to write its save, then calls `done` exactly once.
    /// Uses run loop timers: they still fire while AppKit waits for the answer above.
    private func flushSave(_ done: @escaping () -> Void) {
        var answered = false
        let finish = { [weak self] in
            guard !answered else { return }
            answered = true
            self?.flushed = true
            done()
        }
        func later(_ seconds: TimeInterval) {
            RunLoop.main.add(Timer(timeInterval: seconds, repeats: false) { _ in finish() }, forMode: .common)
        }
        web.evaluateJavaScript("window.__flush && window.__flush(); void 0") { _, _ in later(0.2) }
        later(1.5)
    }

    /// Quitting from our own code: save first, then terminate without waiting on a reply.
    /// (Waiting from inside a dispatched block would freeze the app.)
    private func quit(then: (() -> Void)? = nil) {
        flushSave {
            then?()
            NSApp.terminate(nil)
        }
    }

    // MARK: The bridge

    @MainActor
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.protocol == GameFiles.scheme,
              let body = message.body as? [String: Any],
              let command = body["cmd"] as? String else { return (nil, "Refused") }
        switch command {
        case "load":
            return (store.load() ?? "", nil)
        case "save":
            guard let data = body["data"] as? String, data.utf8.count < 2_000_000 else { return (false, nil) }
            return (store.save(data), nil)
        case "loadBench":
            return (bench.load() ?? "", nil)
        case "saveBench":
            guard let data = body["data"] as? String, data.utf8.count < 2_000_000 else { return (false, nil) }
            return (bench.save(data), nil)
        case "info":
            // Creator mode is offered only where this file has been put.
            let creator = FileManager.default.fileExists(atPath: options.dataDir.appendingPathComponent("creator-mode").path)
            return (["version": updater.current, "native": true, "creator": creator], nil)
        case "checkUpdate":
            do {
                return (try await updater.check(), nil)
            } catch {
                return (["error": error.localizedDescription], nil)
            }
        case "installUpdate":
            do {
                let app = try await updater.install { [weak self] stage, fraction in
                    DispatchQueue.main.async { self?.report(stage, fraction) }
                }
                // Let the game show its last word before the app restarts.
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
                    self?.quit { Updater.relaunch(app, arguments: self?.options.relaunchArguments ?? []) }
                }
                return (["ok": true], nil)
            } catch {
                Log.write("Update failed: \(error.localizedDescription)")
                return (["error": error.localizedDescription], nil)
            }
        case "fullscreen":
            window.toggleFullScreen(nil)
            return (true, nil)
        case "log":
            Log.write("game: \(body["message"] as? String ?? "")")
            return (true, nil)
        default:
            return (nil, "Unknown command")
        }
    }

    private func report(_ stage: String, _ fraction: Double) {
        web.callAsyncJavaScript("window.__updateProgress && window.__updateProgress(stage, fraction)",
                                arguments: ["stage": stage, "fraction": fraction], in: nil, in: .page)
    }

    // MARK: Only the game's own pages may load

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.request.url?.scheme == GameFiles.scheme ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        Log.write("The game view stopped unexpectedly; reloading.")
        webView.load(URLRequest(url: GameFiles.start))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if let out = options.selfTest { selfTest(picture: out) }
        if options.pressUpdate { pressUpdateButton() }
        if let folder = options.tour, options.relaunchArguments.contains("--data-dir") { Task { @MainActor in await tour(into: folder) } }
    }

    // MARK: Automated checks

    @MainActor
    private func run(_ script: String) async throws -> Any? {
        try await web.callAsyncJavaScript(script, arguments: [:], in: nil, contentWorld: .page)
    }

    @MainActor
    private func pause(_ seconds: Double) async {
        try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
    }

    /// A mouse event at a point in the page, delivered through AppKit like the player's own.
    @MainActor
    private func mouse(_ type: NSEvent.EventType, _ at: CGPoint) {
        let event = NSEvent.mouseEvent(with: type, location: web.convert(at, to: nil), modifierFlags: [],
                                       timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                                       context: nil, eventNumber: 0, clickCount: 1, pressure: type == .leftMouseUp ? 0 : 1)
        guard let event else { return }
        // Handed to the game view itself: the window would drop it while the screen is locked.
        switch type {
        case .leftMouseDown: web.mouseDown(with: event)
        case .leftMouseDragged: web.mouseDragged(with: event)
        default: web.mouseUp(with: event)
        }
    }

    @MainActor
    private func drag(from: CGPoint, to: CGPoint) async {
        mouse(.leftMouseDown, from)
        for step in 1...8 {
            await pause(0.04)
            let k = CGFloat(step) / 8
            mouse(.leftMouseDragged, CGPoint(x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k))
        }
        await pause(0.1)
    }

    /// Where the hero who would fire is on screen.
    @MainActor
    private func aimPoint() async throws -> CGPoint? {
        guard let at = try await run("return globalThis.__app.battle.aimPoint();") as? [String: Double],
              let x = at["x"], let y = at["y"] else { return nil }
        return CGPoint(x: x, y: y)
    }

    /// Starts a practice battle and aims with the mouse: a click must not fire, a drag must.
    @MainActor
    private func mouseTest() async throws -> String {
        _ = try await run("""
        globalThis.__show('battle', { mode: 'local' });
        const pause = (ms) => new Promise((done) => setTimeout(done, ms));
        const b = globalThis.__app.battle;
        for (let i = 0; i < 100 && !(b.state.phase === 'aim' && b.controller.turnDelay <= 0); i++) await pause(100);
        await pause(1500);
        """)
        guard let hero = try await aimPoint() else { return "no hero to aim" }
        _ = try await run("""
        globalThis.__clicks = 0;
        document.getElementById('game').addEventListener('pointerup', () => { globalThis.__clicks += 1; });
        """)
        let shots = "return globalThis.__app.battle.state.sides.reduce((n, s) => n + s.tally.shots, 0);"
        let beside = CGPoint(x: hero.x + 40, y: hero.y)
        mouse(.leftMouseDown, beside)
        await pause(0.1)
        mouse(.leftMouseUp, beside)
        await pause(0.6)
        let afterClick = try await run(shots) as? Int
        let heard = try await run("return globalThis.__clicks;") as? Int
        let pulled = CGPoint(x: hero.x - 90, y: hero.y + 55)
        await drag(from: hero, to: pulled)
        mouse(.leftMouseUp, pulled)
        await pause(0.9)
        let afterDrag = try await run(shots) as? Int
        return "clickHolds=\(heard == 1 && afterClick == 0) dragFires=\(afterDrag == 1)"
    }

    /// Test runs play every sound into a muted output, so nobody hears them.
    private static let quietScript = WKUserScript(source: """
    window.AudioContext = class extends window.AudioContext {
      constructor() {
        super();
        const mute = this.createGain();
        mute.gain.value = 0;
        mute.connect(super.destination);
        Object.defineProperty(this, 'destination', { value: mute });
      }
    };
    """, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page)

    /// A locked or buried window draws no frames. For the tour the app calls them itself,
    /// and animations jump straight to where they end.
    private static let tourScript = WKUserScript(source: """
    const due = new Map();
    let next = 1;
    window.requestAnimationFrame = (fn) => { due.set(next, fn); return next++; };
    window.cancelAnimationFrame = (id) => { due.delete(id); };
    window.__pump = () => { const now = performance.now(); const run = [...due.values()]; due.clear(); run.forEach((fn) => fn(now)); };
    document.addEventListener('DOMContentLoaded', () => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition: none !important; }');
      document.adoptedStyleSheets = [sheet];
    });
    """, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page)

    /// Visits every screen and saves a picture of each, to review the look in the real app.
    @MainActor
    private func tour(into folder: String) async {
        let out = URL(fileURLWithPath: folder)
        try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
        let frames = Timer(timeInterval: 1.0 / 30, repeats: true) { [weak self] _ in
            self?.web.evaluateJavaScript("window.__pump && window.__pump(); void 0")
        }
        RunLoop.main.add(frames, forMode: .common)
        func picture(_ name: String, after seconds: Double = 1.5) async {
            await pause(seconds)
            if let image = try? await web.takeSnapshot(configuration: nil), let tiff = image.tiffRepresentation,
               let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) {
                try? png.write(to: out.appendingPathComponent("\(name).png"))
            }
        }
        let myTurn = """
        const pause = (ms) => new Promise((done) => setTimeout(done, ms));
        const mine = () => { const b = globalThis.__app.battle; return b.state.phase === 'aim' && b.state.active === 0 && b.controller.turnDelay <= 0; };
        for (let i = 0; i < 200 && !mine(); i++) await pause(100);
        await pause(1800);
        """
        do {
            await picture("menu", after: 3)
            for screen in ["warroom", "local", "workshop", "barracks", "chests", "quests", "season", "profile", "settings", "online"] {
                _ = try await run("globalThis.__show('\(screen)');")
                await picture(screen)
                if screen == "barracks" {
                    _ = try await run("[...document.querySelectorAll('button')].find((b) => b.textContent.includes('Test character'))?.click();")
                    await picture("range", after: 2)
                }
            }
            // Creator mode is pictured too, where this data folder has it switched on.
            _ = try await run("const app = globalThis.__app; if (app.creator) { const m = await import('/js/ui/creator/builder.js'); await m.enterCreator(); }")
            await picture("creator")
            _ = try await run("if (globalThis.__app.creator) globalThis.__show('battle', { mode: 'creator', seed: 7 });")
            await picture("creator-battle", after: 3)
            _ = try await run("globalThis.__show('menu');")

            _ = try await run("globalThis.__show('battle', { mode: 'ai' });")
            _ = try await run(myTurn)
            await picture("battle", after: 0.4)
            if let hero = try await aimPoint() {
                let pulled = CGPoint(x: hero.x - 100, y: hero.y + 70)
                await drag(from: hero, to: pulled)
                await picture("battle-aim", after: 0.5)
                mouse(.leftMouseUp, pulled)
                await picture("battle-shot", after: 0.7)
            }
            _ = try await run(myTurn)
            // Jump to the last throws, to see them counted down.
            _ = try await run("const b = globalThis.__app.battle; b.state.round = 25; b.skipTurn();")
            _ = try await run("for (let i = 0; i < 80 && !document.querySelector('.countdown'); i++) await new Promise((done) => setTimeout(done, 100));")
            await picture("countdown", after: 0.8)
            _ = try await run(myTurn)
            _ = try await run("const b = globalThis.__app.battle; b.state.sides[1].crew.forEach((m) => { m.alive = false; m.hp = 0; }); b.shoot(-1.1, 0.5);")
            _ = try await run("for (let i = 0; i < 150 && !document.querySelector('.finale .go'); i++) await new Promise((done) => setTimeout(done, 100));")
            await picture("finale", after: 1)
            _ = try await run("document.querySelector('.finale .go')?.click();")
            _ = try await run("for (let i = 0; i < 100 && !document.querySelector('.spoils'); i++) await new Promise((done) => setTimeout(done, 100));")
            await picture("results", after: 3)
            print("TOUR done")
        } catch {
            print("TOUR failed: \(error)")
        }
        fflush(stdout)
        NSApp.terminate(nil)
    }

    private func selfTest(picture: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            guard let self else { return }
            let script = """
            let room = 'not tried';
            try { const net = await (await import('/js/net/session.js')).openRoom('host'); room = 'opened ' + net.code; net.close(); }
            catch (e) { room = 'failed: ' + e.message; }
            // A hidden window draws no frames, so drive them with timers for this check.
            if (document.visibilityState !== 'visible') {
              window.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 16);
              await new Promise((done) => setTimeout(done, 2500));
            }
            const countFrames = () => new Promise((done) => {
              let frames = 0; const from = performance.now();
              const tick = () => { frames++; if (performance.now() - from < 1000) requestAnimationFrame(tick); else done(frames); };
              requestAnimationFrame(tick); setTimeout(() => done(frames), 1500);
            });
            const menuFrames = await countFrames();
            globalThis.__show('battle', { mode: 'local' });
            const battleFrames = await countFrames();
            await new Promise((done) => setTimeout(done, 1500));
            const canvas = document.getElementById('game');
            const pixel = Array.from(canvas.getContext('2d').getImageData(canvas.width >> 1, canvas.height >> 2, 1, 1).data);
            return JSON.stringify({ menuFrames, battleFrames, visibility: document.visibilityState, pixel,
              origin: location.origin, secure: isSecureContext, crypto: !!crypto.subtle,
              booted: !!globalThis.__app, screen: globalThis.__app?.current, version: (await window.webkit.messageHandlers.bridge.postMessage({ cmd: 'info' })).version,
              tiles: document.querySelectorAll('.tile').length, room });
            """
            self.web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
                switch result {
                case .success(let value):
                    print("SELFTEST \(value)")
                    Log.write("SELFTEST \(value)")
                case .failure(let error): print("SELFTEST-FAILED \(error)")
                }
                Task { @MainActor in
                    let verdict = (try? await self.mouseTest()) ?? "mouse test did not run"
                    print("SELFTEST-MOUSE \(verdict)")
                    Log.write("SELFTEST-MOUSE \(verdict)")
                    self.finishSelfTest(picture: picture)
                }
            }
        }
    }

    private func finishSelfTest(picture: String) {
        self.web.takeSnapshot(with: nil) { image, error in
            if let tiff = image?.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff),
               let png = bitmap.representation(using: .png, properties: [:]) {
                try? png.write(to: URL(fileURLWithPath: picture))
            } else {
                print("SELFTEST-NO-PICTURE \(String(describing: error))")
            }
            fflush(stdout)
            // From a timer, like a Quit chosen in the menu, so that path is checked too.
            RunLoop.main.add(Timer(timeInterval: 0.1, repeats: false) { _ in NSApp.terminate(nil) }, forMode: .common)
        }
    }

    private func pressUpdateButton() {
        let script = """
        await new Promise((done) => setTimeout(done, 2000));
        await window.__openUpdates();
        await new Promise((done) => setTimeout(done, 800));
        const button = [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Download and install'));
        const panel = document.querySelector('.notes')?.textContent;
        if (!button) return 'no update button: ' + document.body.innerText.slice(0, 300);
        button.click();
        return 'pressed "' + button.textContent + '", notes shown: ' + panel;
        """
        web.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { result in
            Log.write("UPDATE-UI \(result)")
        }
    }

    private func rehearseUpdate() {
        Task { @MainActor in
            do {
                let found = try await updater.check()
                Log.write("Update check: current \(updater.current), latest \(found["latest"] ?? "?"), available \(found["available"] ?? false)")
                guard found["available"] as? Bool == true else {
                    quit()
                    return
                }
                let app = try await updater.install { stage, _ in Log.write(stage) }
                Log.write("Installed. Relaunching.")
                // The new copy checks itself, so a rehearsal ends with proof that it starts.
                quit { [options] in
                    Updater.relaunch(app, arguments: ["--data-dir", options.dataDir.path,
                                                      "--selftest", options.dataDir.appendingPathComponent("after-update.png").path])
                }
            } catch {
                Log.write("Update failed: \(error.localizedDescription)")
                quit()
            }
        }
    }
}
