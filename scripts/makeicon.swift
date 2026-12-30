// Draws the app icon (a little keep on wheels at dusk) into an .iconset folder.
// usage: swift scripts/makeicon.swift OUT.iconset
import AppKit

let out = URL(fileURLWithPath: CommandLine.arguments[1])
try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)

func color(_ hex: Int, _ alpha: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: alpha)
}
let ink = color(0x241A2E)

/// Draws on a 1024 point canvas with the origin at the bottom left.
func paint() {
    let tile = NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 186, yRadius: 186)
    NSGraphicsContext.saveGraphicsState()
    tile.addClip()
    NSGradient(colors: [color(0x2B1E55), color(0x8A3F78), color(0xF08A4B), color(0xFFD27A)])!
        .draw(in: NSRect(x: 100, y: 100, width: 824, height: 824), angle: -90)
    color(0xFFF0B8).setFill()
    NSBezierPath(ovalIn: NSRect(x: 660, y: 620, width: 150, height: 150)).fill()
    color(0x6B3A66).setFill()
    let hills = NSBezierPath()
    hills.move(to: NSPoint(x: 100, y: 300))
    hills.curve(to: NSPoint(x: 560, y: 330), controlPoint1: NSPoint(x: 230, y: 520), controlPoint2: NSPoint(x: 380, y: 420))
    hills.curve(to: NSPoint(x: 924, y: 380), controlPoint1: NSPoint(x: 700, y: 500), controlPoint2: NSPoint(x: 830, y: 450))
    hills.line(to: NSPoint(x: 924, y: 100))
    hills.line(to: NSPoint(x: 100, y: 100))
    hills.fill()

    func inked(_ path: NSBezierPath, _ fill: NSColor, _ width: CGFloat = 18) {
        fill.setFill()
        path.fill()
        ink.setStroke()
        path.lineWidth = width
        path.lineJoinStyle = .round
        path.stroke()
    }
    let ground = NSBezierPath()
    ground.move(to: NSPoint(x: 60, y: 250))
    ground.curve(to: NSPoint(x: 964, y: 262), controlPoint1: NSPoint(x: 340, y: 292), controlPoint2: NSPoint(x: 640, y: 210))
    ground.line(to: NSPoint(x: 964, y: 60))
    ground.line(to: NSPoint(x: 60, y: 60))
    ground.close()
    inked(ground, color(0x5FA64A))

    // Keep
    inked(NSBezierPath(rect: NSRect(x: 318, y: 352, width: 388, height: 320)), color(0xC8CCD8))
    for i in 0..<4 {
        inked(NSBezierPath(roundedRect: NSRect(x: 318 + CGFloat(i) * 108, y: 664, width: 66, height: 70), xRadius: 8, yRadius: 8), color(0xC8CCD8))
    }
    for x in [382.0, 566.0] {
        let window = NSBezierPath()
        window.move(to: NSPoint(x: x, y: 480))
        window.line(to: NSPoint(x: x, y: 560))
        window.appendArc(withCenter: NSPoint(x: x + 38, y: 560), radius: 38, startAngle: 180, endAngle: 0, clockwise: true)
        window.line(to: NSPoint(x: x + 76, y: 480))
        window.close()
        inked(window, color(0x3A2A48), 14)
    }
    inked(NSBezierPath(roundedRect: NSRect(x: 290, y: 330, width: 444, height: 56), xRadius: 18, yRadius: 18), color(0x9B6A3E))

    // Flag
    ink.setStroke()
    let pole = NSBezierPath()
    pole.move(to: NSPoint(x: 512, y: 720))
    pole.line(to: NSPoint(x: 512, y: 860))
    pole.lineWidth = 18
    pole.stroke()
    let flag = NSBezierPath()
    flag.move(to: NSPoint(x: 516, y: 856))
    flag.line(to: NSPoint(x: 654, y: 822))
    flag.line(to: NSPoint(x: 516, y: 776))
    flag.close()
    inked(flag, color(0xE5533D))

    for x in [368.0, 656.0] {
        let center = NSPoint(x: x, y: 306)
        inked(NSBezierPath(ovalIn: NSRect(x: center.x - 82, y: center.y - 82, width: 164, height: 164)), color(0xA9713F), 22)
        ink.setStroke()
        for k in 0..<4 {
            let a = CGFloat(k) * .pi / 4
            let spoke = NSBezierPath()
            spoke.move(to: NSPoint(x: center.x - cos(a) * 72, y: center.y - sin(a) * 72))
            spoke.line(to: NSPoint(x: center.x + cos(a) * 72, y: center.y + sin(a) * 72))
            spoke.lineWidth = 13
            spoke.stroke()
        }
        inked(NSBezierPath(ovalIn: NSRect(x: center.x - 24, y: center.y - 24, width: 48, height: 48)), color(0xFFC43D), 12)
    }
    NSGraphicsContext.restoreGraphicsState()
}

for (name, pixels) in [("16x16", 16), ("16x16@2x", 32), ("32x32", 32), ("32x32@2x", 64), ("128x128", 128),
                       ("128x128@2x", 256), ("256x256", 256), ("256x256@2x", 512), ("512x512", 512), ("512x512@2x", 1024)] {
    let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels, bitsPerSample: 8,
                                  samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                  colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
    NSGraphicsContext.current!.cgContext.scaleBy(x: CGFloat(pixels) / 1024, y: CGFloat(pixels) / 1024)
    paint()
    NSGraphicsContext.restoreGraphicsState()
    try bitmap.representation(using: .png, properties: [:])!.write(to: out.appendingPathComponent("icon_\(name).png"))
}
