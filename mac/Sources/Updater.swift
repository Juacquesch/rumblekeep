import AppKit
import CryptoKit

/// Fetches newer releases from the game's GitHub repository and swaps the app for them.
///
/// A download is only installed if it came over HTTPS from the release feed, matches
/// the SHA-256 GitHub reports for it, is signed with the developer's update key, is
/// this app (same identifier), carries exactly the newer version number, and has an
/// intact code signature.
final class Updater {
    struct Release {
        let version: String
        let notes: String
        let archive: URL
        let sha256: String
        let signature: URL
    }

    struct Problem: LocalizedError {
        let errorDescription: String?
        init(_ text: String) { errorDescription = text }
    }

    private let feed: URL
    private var latest: Release?
    private var busy = false

    let current = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.0.0"

    init(feed: URL) {
        self.feed = feed
    }

    static func isNewer(_ a: String, than b: String) -> Bool {
        let x = a.split(separator: ".").map { Int($0) ?? 0 }
        let y = b.split(separator: ".").map { Int($0) ?? 0 }
        for i in 0..<max(x.count, y.count) {
            let left = i < x.count ? x[i] : 0
            let right = i < y.count ? y[i] : 0
            if left != right { return left > right }
        }
        return false
    }

    /// Only the feed itself may point at local files, and only when rehearsing.
    private func trusted(_ url: URL) -> Bool {
        url.scheme == "https" || (feed.isFileURL && url.isFileURL)
    }

    private func fetch(_ url: URL, accept: String) async throws -> Data {
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 30)
        request.setValue(accept, forHTTPHeaderField: "Accept")
        request.setValue("Rumblekeep-Updater", forHTTPHeaderField: "User-Agent")
        let (data, response) = try await URLSession.shared.data(for: request)
        if let http = response as? HTTPURLResponse, http.statusCode != 200 {
            if http.statusCode == 404 { throw Problem("No releases have been published yet.") }
            if http.statusCode == 403 || http.statusCode == 429 { throw Problem("GitHub is busy. Try again in a little while.") }
            throw Problem("The update server answered \(http.statusCode).")
        }
        return data
    }

    /// Returns what the game's Updates panel shows.
    func check() async throws -> [String: Any] {
        let data = try await fetch(feed, accept: "application/vnd.github+json")
        guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let tag = json["tag_name"] as? String else {
            throw Problem("The release list could not be read.")
        }
        let version = tag.hasPrefix("v") ? String(tag.dropFirst()) : tag
        let notes = String((json["body"] as? String ?? "").prefix(6000))
        let available = Self.isNewer(version, than: current)
        latest = nil
        if available {
            let assets = json["assets"] as? [[String: Any]] ?? []
            let name = "Rumblekeep-\(version).zip"
            func asset(_ name: String) -> (url: URL, digest: String?)? {
                guard let found = assets.first(where: { $0["name"] as? String == name }),
                      let link = found["browser_download_url"] as? String,
                      let url = URL(string: link), trusted(url) else { return nil }
                return (url, found["digest"] as? String)
            }
            guard let zip = asset(name), let digest = zip.digest, digest.hasPrefix("sha256:") else {
                throw Problem("Version \(version) is out, but its download is not ready yet.")
            }
            guard let signature = asset(name + ".sig") else {
                throw Problem("Version \(version) is out, but it is not signed, so it cannot be installed.")
            }
            latest = Release(version: version, notes: notes, archive: zip.url,
                             sha256: String(digest.dropFirst(7)).lowercased(), signature: signature.url)
        }
        return ["available": available, "current": current, "latest": version, "notes": notes]
    }

    private func run(_ tool: String, _ arguments: [String]) throws {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: tool)
        process.arguments = arguments
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        try process.run()
        process.waitUntilExit()
        if process.terminationStatus != 0 {
            throw Problem("\(URL(fileURLWithPath: tool).lastPathComponent) failed (\(process.terminationStatus)).")
        }
    }

    /// Downloads, checks and swaps in the release found by `check()`.
    /// Returns the app's path, ready to relaunch.
    func install(progress: @escaping (String, Double) -> Void) async throws -> URL {
        guard let release = latest else { throw Problem("Check for updates first.") }
        guard !busy else { throw Problem("An update is already being installed.") }
        busy = true
        defer { busy = false }

        let app = Bundle.main.bundleURL
        let files = FileManager.default
        if app.path.contains("/AppTranslocation/") || !files.isWritableFile(atPath: app.deletingLastPathComponent().path) {
            throw Problem("Move Rumblekeep to your Applications folder, open it from there, then update.")
        }

        // A staging folder on the same disk as the app, so the swap is a rename.
        let staging = try files.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: app, create: true)
        defer { try? files.removeItem(at: staging) }

        progress("Downloading \(release.version)…", 0.15)
        let data = try await fetch(release.archive, accept: "application/octet-stream")

        progress("Checking the download…", 0.6)
        let digest = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        guard digest == release.sha256 else { throw Problem("The download was damaged or changed. Nothing was installed.") }
        // GitHub's digest only says the file arrived intact. This says who made it.
        let signed = String(decoding: try await fetch(release.signature, accept: "application/octet-stream"), as: UTF8.self)
        guard let signature = Data(base64Encoded: signed.trimmingCharacters(in: .whitespacesAndNewlines)),
              UpdateKey.accepts(signature, for: data) else {
            throw Problem("This download is not signed by Rumblekeep's developer. Nothing was installed.")
        }

        let archive = staging.appendingPathComponent("update.zip")
        try data.write(to: archive)
        let unpacked = staging.appendingPathComponent("unpacked")
        try run("/usr/bin/ditto", ["-x", "-k", archive.path, unpacked.path])

        let candidate = unpacked.appendingPathComponent("Rumblekeep.app")
        let info = NSDictionary(contentsOf: candidate.appendingPathComponent("Contents/Info.plist"))
        guard info?["CFBundleIdentifier"] as? String == Bundle.main.bundleIdentifier,
              info?["CFBundleShortVersionString"] as? String == release.version,
              Self.isNewer(release.version, than: current) else {
            throw Problem("The download is not the version it claims to be. Nothing was installed.")
        }
        try run("/usr/bin/codesign", ["--verify", "--deep", "--strict", candidate.path])

        progress("Installing…", 0.85)
        // Swaps the bundle in one step; the old one is restored if anything fails.
        _ = try files.replaceItemAt(app, withItemAt: candidate)
        return app
    }

    /// Opens the new copy once this one has gone.
    static func relaunch(_ app: URL, arguments: [String]) {
        let script = "while /bin/kill -0 \"$1\" 2>/dev/null; do /bin/sleep 0.2; done; app=\"$2\"; shift 2; /usr/bin/open -n \"$app\" --args \"$@\""
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/sh")
        process.arguments = ["-c", script, "rumblekeep-relaunch", String(ProcessInfo.processInfo.processIdentifier), app.path] + arguments
        do {
            try process.run()
        } catch {
            Log.write("Relaunch failed: \(error.localizedDescription)")
        }
    }
}
