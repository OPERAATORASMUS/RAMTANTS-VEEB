import Foundation
import ImageIO
import Vision

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let thumbs = root.appendingPathComponent("images/thumbs")
let output = root.appendingPathComponent("photo-layout.json")
let categories = ["urituse", "labimangu"]
let options: NSDictionary = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: 700
]

var layout: [String: [String: [String: Double]]] = [:]
var processed = 0
let files = categories.flatMap { category -> [(String, URL)] in
    let folder = thumbs.appendingPathComponent(category)
    let paths = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    return paths.filter { $0.pathExtension.lowercased() == "jpg" }.sorted { $0.lastPathComponent < $1.lastPathComponent }.map { (category, $0) }
}

for (category, url) in files {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options) else {
        fputs("Could not read \(url.lastPathComponent)\n", stderr)
        continue
    }

    var focusX = 0.5
    var focusY = 0.5
    let request = VNDetectHumanRectanglesRequest()
    request.upperBodyOnly = false
    do {
        try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
        let people = (request.results ?? []).filter { $0.confidence >= 0.25 }
        if !people.isEmpty {
            var xSum = 0.0
            var ySum = 0.0
            var weightSum = 0.0
            for person in people {
                let box = person.boundingBox
                let weight = max(0.01, Double(box.width * box.height).squareRoot()) * Double(person.confidence)
                xSum += Double(box.midX) * weight
                ySum += Double(1 - box.midY) * weight
                weightSum += weight
            }
            focusX = min(0.9, max(0.1, xSum / weightSum))
            focusY = min(0.9, max(0.1, ySum / weightSum))
        }
    } catch {
        fputs("Vision skipped \(url.lastPathComponent): \(error)\n", stderr)
    }

    layout[category, default: [:]][url.lastPathComponent] = [
        "width": Double(image.width),
        "height": Double(image.height),
        "focusX": focusX,
        "focusY": focusY
    ]
    processed += 1
    if processed % 50 == 0 || processed == files.count {
        print("Crop focal points: \(processed)/\(files.count)")
    }
}

let data = try JSONSerialization.data(withJSONObject: layout, options: [.prettyPrinted, .sortedKeys])
try data.write(to: output)
print("Wrote \(output.path)")
