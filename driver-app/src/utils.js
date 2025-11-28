/**
 * Calculates the "Intersection over Union" (IoU) to filter overlapping boxes.
 */
export function iou(box1, box2) {
    const [x1, y1, w1, h1] = box1;
    const [x2, y2, w2, h2] = box2;
    const xx1 = Math.max(x1 - w1 / 2, x2 - w2 / 2);
    const yy1 = Math.max(y1 - h1 / 2, y2 - h2 / 2);
    const xx2 = Math.min(x1 + w1 / 2, x2 + w2 / 2);
    const yy2 = Math.min(y1 + h1 / 2, y2 + h2 / 2);
    const w = Math.max(0, xx2 - xx1);
    const h = Math.max(0, yy2 - yy1);
    const inter = w * h;
    const union = w1 * h1 + w2 * h2 - inter;
    return inter / union;
}

/**
 * The YOLO output is a flat array. We must decode it.
 * YOLOv8 Output Shape: [1, 8, 2100] (for 4 classes)
 * Layout: [x, y, w, h, class1, class2, class3, class4] (repeated 2100 times)
 * But in ONNX output it is transposed: 
 * Row 0: all x values
 * Row 1: all y values
 * ...
 */
export function processOutput(output, imgWidth, imgHeight) {
    let boxes = [];
    const numClasses = 4; 
    const numElements = 4 + numClasses; // 8 rows total
    const data = output.data;
    const numAnchors = 2100; // Standard for 320x320 input

    for (let i = 0; i < numAnchors; i++) {
        // Find the best class score for this anchor
        let maxScore = 0;
        let maxClass = -1;

        // Loop through the 4 classes (Rows 4, 5, 6, 7)
        for (let c = 0; c < numClasses; c++) {
            const score = data[(4 + c) * numAnchors + i]; // Row offset * width + col
            if (score > maxScore) {
                maxScore = score;
                maxClass = c;
            }
        }

        // If confidence is high enough (e.g., > 50%)
        if (maxScore > 0.75) {
            const x = data[0 * numAnchors + i];
            const y = data[1 * numAnchors + i];
            const w = data[2 * numAnchors + i];
            const h = data[3 * numAnchors + i];

            boxes.push({
                classId: maxClass,
                probability: maxScore,
                box: [x, y, w, h] // cx, cy, w, h
            });
        }
    }

    // Non-Maximum Suppression (Remove duplicate boxes for same object)
    boxes.sort((a, b) => b.probability - a.probability);
    const result = [];
    while (boxes.length > 0) {
        const current = boxes.shift();
        result.push(current);
        // Filter out boxes that overlap too much with the current one
        boxes = boxes.filter(box => iou(current.box, box.box) < 0.5);
    }

    return result;
}