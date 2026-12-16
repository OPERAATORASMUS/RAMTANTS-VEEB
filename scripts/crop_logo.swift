import AppKit
import Foundation

guard CommandLine.arguments.count == 3 else {
    fatalError("Usage: swift crop_logo.swift input.png output.png")
}

let inputURL = URL(fileURLWithPath: CommandLine.arguments[1])
let outputURL = URL(fileURLWithPath: CommandLine.arguments[2])
let inputData = try Data(contentsOf: inputURL)
guard let source = NSBitmapImageRep(data: inputData), let sourceCG = source.cgImage else {
    fatalError("Could not read the PNG logo")
}

var left = source.pixelsWide
var top = source.pixelsHigh
var right = 0
var bottom = 0
for y in 0..<source.pixelsHigh {
    for x in 0..<source.pixelsWide {
        guard let color = source.colorAt(x: x, y: y)?.usingColorSpace(.deviceRGB), color.alphaComponent > 0.015 else { continue }
        left = min(left, x)
        top = min(top, y)
        right = max(right, x)
        bottom = max(bottom, y)
    }
}

let padding = 8
left = max(0, left - padding)
top = max(0, top - padding)
right = min(source.pixelsWide - 1, right + padding)
bottom = min(source.pixelsHigh - 1, bottom + padding)
let bounds = CGRect(x: left, y: source.pixelsHigh - bottom - 1, width: right - left + 1, height: bottom - top + 1)
guard let cropped = sourceCG.cropping(to: bounds) else { fatalError("Could not crop the logo") }
let png = NSBitmapImageRep(cgImage: cropped)
guard let data = png.representation(using: .png, properties: [:]) else { fatalError("Could not encode the cropped logo") }
try data.write(to: outputURL)
print("Wrote \(cropped.width) × \(cropped.height) logo to \(outputURL.path)")
