import CryptoKit
import Foundation

/// The public half of the update signing key. The private half is not in this
/// repository: it stays on the developer's Mac (see scripts/release.sh).
enum UpdateKey {
    static let publicKey = "1WzgYKgUD+pSEUxcNO9z8zhLUejFBInierRWOSIuGJw="

    static func accepts(_ signature: Data, for data: Data) -> Bool {
        guard let raw = Data(base64Encoded: publicKey),
              let key = try? Curve25519.Signing.PublicKey(rawRepresentation: raw) else { return false }
        return key.isValidSignature(signature, for: data)
    }
}
