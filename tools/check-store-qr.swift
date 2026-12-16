// Called by check-search.py with pairs of PNG paths and verified App Store links.
// Core Image works offline. Rebuild only on an explicit --write-qr request.
import AppKit
import CoreImage
import Foundation

let context = CIContext(options: [.useSoftwareRenderer: true])
let detector = CIDetector(ofType: CIDetectorTypeQRCode, context: context,
                          options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])!
var args = CommandLine.arguments.dropFirst()
let write = args.first == "--write-qr"
if write { args = args.dropFirst() }

func decode(_ data: Data) -> String? {
    guard let image = CIImage(data: data) else { return nil }
    let matches = detector.features(in: image)
    guard matches.count == 1 else { return nil }
    return (matches.first as? CIQRCodeFeature)?.messageString
}

func png(_ link: String) -> Data {
    let generator = CIFilter(name: "CIQRCodeGenerator", parameters: [
        "inputMessage": Data(link.utf8), "inputCorrectionLevel": "M"
    ])!
    let code = generator.outputImage!
    let paper = CIImage(color: .white).cropped(to: code.extent.insetBy(dx: -4, dy: -4))
    let image = code.composited(over: paper).transformed(by: CGAffineTransform(scaleX: 6, y: 6))
    let bitmap = context.createCGImage(image, from: image.extent)!
    return NSBitmapImageRep(cgImage: bitmap).representation(using: .png, properties: [:])!
}

guard !args.isEmpty && args.count.isMultiple(of: 2) else { exit(2) }
while let path = args.first {
    let url = URL(fileURLWithPath: path)
    let link = args.dropFirst().first!
    args = args.dropFirst(2)
    if write {
        let data = png(link)
        guard decode(data) == link else {
            print("Could not verify generated image for", url.lastPathComponent)
            exit(1)
        }
        try data.write(to: url, options: .atomic)
    }
    let actual = decode(try Data(contentsOf: url))
    guard actual == link else {
        print("QR mismatch", url.lastPathComponent, actual ?? "unreadable", "expected", link)
        exit(1)
    }
    print("Verified", url.lastPathComponent, link)
}
