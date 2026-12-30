// Signs updates. The private key stays on the developer's Mac; installed games only
// accept downloads signed with it (Ed25519).
//
//   swift scripts/sign.swift keygen <key-file>                    make a key, never overwrites
//   swift scripts/sign.swift public <key-file>                    print its public half
//   swift scripts/sign.swift sign <key-file> <file>               print the file's signature
//   swift scripts/sign.swift verify <public> <file> <sig-file>    check a signature
import CryptoKit
import Foundation

func fail(_ text: String) -> Never {
    FileHandle.standardError.write(Data("sign: \(text)\n".utf8))
    exit(1)
}

func bytes(_ path: String) -> Data {
    guard let data = FileManager.default.contents(atPath: path) else { fail("cannot read \(path)") }
    return data
}

func decode(_ text: String) -> Data {
    guard let data = Data(base64Encoded: text.trimmingCharacters(in: .whitespacesAndNewlines)) else { fail("not base64") }
    return data
}

func privateKey(_ path: String) -> Curve25519.Signing.PrivateKey {
    let raw = decode(String(decoding: bytes(path), as: UTF8.self))
    guard let key = try? Curve25519.Signing.PrivateKey(rawRepresentation: raw) else { fail("\(path) is not a signing key") }
    return key
}

let arguments = Array(CommandLine.arguments.dropFirst())

switch (arguments.first, arguments.count) {
case ("keygen", 2):
    let url = URL(fileURLWithPath: arguments[1])
    do {
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(),
                                                withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
    } catch {
        fail(error.localizedDescription)
    }
    let key = Curve25519.Signing.PrivateKey()
    // O_EXCL: an existing key is never replaced, since installed games depend on it.
    let file = open(url.path, O_WRONLY | O_CREAT | O_EXCL, 0o600)
    if file < 0 { fail("\(url.path) already exists or cannot be written") }
    let line = Data((key.rawRepresentation.base64EncodedString() + "\n").utf8)
    let written = line.withUnsafeBytes { write(file, $0.baseAddress, line.count) }
    close(file)
    if written != line.count { fail("could not write the key") }
    print(key.publicKey.rawRepresentation.base64EncodedString())

case ("public", 2):
    print(privateKey(arguments[1]).publicKey.rawRepresentation.base64EncodedString())

case ("sign", 3):
    guard let signature = try? privateKey(arguments[1]).signature(for: bytes(arguments[2])) else { fail("signing failed") }
    print(signature.base64EncodedString())

case ("verify", 4):
    guard let key = try? Curve25519.Signing.PublicKey(rawRepresentation: decode(arguments[1])) else { fail("bad public key") }
    let signature = decode(String(decoding: bytes(arguments[3]), as: UTF8.self))
    if !key.isValidSignature(signature, for: bytes(arguments[2])) { fail("the signature does not match") }

default:
    fail("usage: keygen <key> | public <key> | sign <key> <file> | verify <public> <file> <sig>")
}
