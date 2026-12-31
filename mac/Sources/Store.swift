import Foundation

/// A save file, written atomically with the previous version kept beside it.
struct Store {
    let folder: URL
    var name = "save"
    private var file: URL { folder.appendingPathComponent("\(name).json") }
    private var backup: URL { folder.appendingPathComponent("\(name).backup.json") }

    private func readable(_ url: URL) -> String? {
        guard let data = try? Data(contentsOf: url),
              (try? JSONSerialization.jsonObject(with: data)) != nil else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func load() -> String? {
        if let current = readable(file) { return current }
        // A damaged save is set aside rather than overwritten by a fresh one.
        if FileManager.default.fileExists(atPath: file.path) {
            let aside = folder.appendingPathComponent("\(name).damaged-\(Int(Date().timeIntervalSince1970)).json")
            try? FileManager.default.moveItem(at: file, to: aside)
        }
        return readable(backup)
    }

    func save(_ json: String) -> Bool {
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            if let previous = readable(file) {
                try previous.write(to: backup, atomically: true, encoding: .utf8)
            }
            try json.write(to: file, atomically: true, encoding: .utf8)
            return true
        } catch {
            Log.write("Save failed: \(error.localizedDescription)")
            return false
        }
    }
}

enum Log {
    private static let file = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("Logs/Rumblekeep/game.log")

    static func write(_ message: String) {
        let line = "\(ISO8601DateFormatter().string(from: Date())) \(message)\n"
        FileHandle.standardError.write(Data(line.utf8))
        try? FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        let size = (try? FileManager.default.attributesOfItem(atPath: file.path)[.size] as? Int) ?? 0
        if size > 1_000_000 { try? FileManager.default.removeItem(at: file) }
        if let handle = try? FileHandle(forWritingTo: file) {
            defer { try? handle.close() }
            _ = try? handle.seekToEnd()
            try? handle.write(contentsOf: Data(line.utf8))
        } else {
            try? Data(line.utf8).write(to: file)
        }
    }
}
