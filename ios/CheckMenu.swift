// A host-side smoke test. Godot draws the menu in a single native view.
// Look for its mode labels so the launch storyboard cannot pass the test.
import Foundation
import Vision

guard CommandLine.arguments.count == 2 else { exit(2) }
let url = URL(fileURLWithPath: CommandLine.arguments[1])
let modes = ["practice", "street", "challenge"]
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["en-US"]
request.customWords = modes + ["loading"]

// The simulator may capture a landscape game in portrait coordinates.
for orientation: CGImagePropertyOrientation in [.up, .left, .right] {
    do {
        try VNImageRequestHandler(url: url, orientation: orientation).perform([request])
    } catch {
        print("Vision could not read the simulator image", error)
        exit(2)
    }
    let text = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
        .joined(separator: " ").lowercased()
    let visible = modes.filter { text.contains($0) }
    if visible.count >= 2 {
        // The mode cards appear before the native game has finished loading.
        if text.contains("loading") {
            print("Waiting for the game to finish loading")
            exit(1)
        }
        print("Ready at game modes", visible.joined(separator: ", "))
        exit(0)
    }
}
print("Waiting for game modes")
exit(1)
