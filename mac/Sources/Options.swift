import AppKit

/// Command line switches. Everything has a sensible default when launched normally.
struct Options {
    /// Where the game's files are read from (`--web DIR` to tweak without rebuilding).
    var webRoot: URL
    var devMode = false
    /// Where the save lives (`--data-dir DIR`).
    var dataDir: URL
    /// The release feed (`--update-feed URL`, used to rehearse an update locally).
    var updateFeed = URL(string: "https://api.github.com/repos/Juacquesch/rumblekeep/releases/latest")!
    /// `--selftest OUT.png`: load the game, report on it, save a picture and quit.
    var selfTest: String?
    /// `--tour DIR`: save a picture of every screen. Needs `--data-dir`, as it plays a battle.
    var tour: String?
    /// `--size 1040x680`: open the window this big, for checking layouts.
    var size: NSSize?
    /// `--selftest-update`: check for an update, install it and relaunch without clicks.
    var selfUpdate = false
    /// `--selftest-update-ui`: open Settings and press its update button, as a player would.
    var pressUpdate = false
    /// What a relaunch after updating is given again.
    var relaunchArguments: [String] = []

    static func parse(_ arguments: [String]) -> Options {
        let resources = Bundle.main.resourceURL ?? URL(fileURLWithPath: ".")
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        var options = Options(webRoot: resources.appendingPathComponent("web"),
                              dataDir: support.appendingPathComponent("Rumblekeep"))
        var rest = arguments.dropFirst()
        while let flag = rest.popFirst() {
            switch flag {
            case "--web":
                if let value = rest.popFirst() {
                    options.relaunchArguments += [flag, value]
                    options.webRoot = URL(fileURLWithPath: (value as NSString).expandingTildeInPath)
                    options.devMode = true
                }
            case "--data-dir":
                if let value = rest.popFirst() {
                    options.relaunchArguments += [flag, value]
                    options.dataDir = URL(fileURLWithPath: value)
                }
            case "--update-feed":
                if let value = rest.popFirst(), let url = URL(string: value) {
                    options.relaunchArguments += [flag, value]
                    options.updateFeed = url
                }
            case "--selftest":
                options.selfTest = rest.popFirst()
            case "--tour":
                options.tour = rest.popFirst()
            case "--size":
                let parts = (rest.popFirst() ?? "").split(separator: "x").compactMap { Double($0) }
                if parts.count == 2 { options.size = NSSize(width: parts[0], height: parts[1]) }
            case "--selftest-update":
                options.selfUpdate = true
            case "--selftest-update-ui":
                options.pressUpdate = true
            default:
                break
            }
        }
        return options
    }
}
