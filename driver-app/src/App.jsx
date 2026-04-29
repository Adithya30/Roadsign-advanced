import React, { useRef, useEffect, useState } from "react";
import Webcam from "react-webcam";

// Define your classes exactly as trained
const CLASSES = ["Traffic Light", "Stop", "Speedlimit", "Crosswalk"];
const COLORS = {
  0: "#00FF00", // Traffic Light (Green)
  1: "#FF0000", // Stop (Red)
  2: "#FFFF00", // Speedlimit (Yellow)
  3: "#00FFFF"  // Crosswalk (Cyan)
};
// Detection confidence threshold
const DETECTION_THRESHOLD = parseFloat(import.meta.env.VITE_DETECTION_THRESHOLD) || 0.75;

const App = () => {
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);
  const workerRef = useRef(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const lastSpokenRef = useRef(0);
  // 1. Initialize Web Worker
  useEffect(() => {
    workerRef.current = new Worker(new URL("./worker.js", import.meta.url), {
      type: "module",
    });

    // Listen for messages from the worker
    workerRef.current.onmessage = (event) => {
      if (event.data.status === "ready") {
        console.log("Model Loaded!");
        setIsLoaded(true);
      } else if (event.data.output) {
        // When we get detections, draw them and request the next frame
        drawBoxes(event.data.output);
        requestAnimationFrame(processFrame);
      }
    };

    // Tell worker to load the model
    workerRef.current.postMessage({ status: "load" });

    return () => workerRef.current.terminate();
  }, []);

  // 2. Start the Loop (once model is loaded)
  useEffect(() => {
    if (isLoaded) {
      // Small delay to ensure video is playing
      setTimeout(processFrame, 500);
    }
  }, [isLoaded]);

  // 3. Process a Single Frame
  const processFrame = () => {
    if (!webcamRef.current || !webcamRef.current.video || !workerRef.current) return;

    const video = webcamRef.current.video;
    if (video.readyState !== 4) {
      requestAnimationFrame(processFrame);
      return;
    }

    const size = 320; // Model input size
    
    // Draw video to an offscreen canvas to resize it to 320x320
    const offscreen = document.createElement("canvas");
    offscreen.width = size;
    offscreen.height = size;
    const ctx = offscreen.getContext("2d");
    ctx.drawImage(video, 0, 0, size, size);

    const imgData = ctx.getImageData(0, 0, size, size);
    
    // Convert RGBA to CHW Float32 Array
    // This looks complex, but it's just rearranging pixels for the AI
    const data = imgData.data;
    const float32Data = new Float32Array(3 * size * size);
    for (let i = 0; i < size * size; i++) {
        // Normalize 0-255 to 0.0-1.0
        const r = data[i * 4] / 255.0;
        const g = data[i * 4 + 1] / 255.0;
        const b = data[i * 4 + 2] / 255.0;
        
        // CHW layout: Red plane, then Green plane, then Blue plane
        float32Data[i] = r;                  // Red
        float32Data[i + size * size] = g;    // Green
        float32Data[i + 2 * size * size] = b; // Blue
    }

    // Send to worker (using transfer for speed)
    workerRef.current.postMessage({ image: float32Data }, [float32Data.buffer]);
  };

  // 4. Draw Boxes on Screen
  const drawBoxes = (detections) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    
    // Clear previous drawings
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const video = webcamRef.current.video;
    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;

    // Scale factor (320x320 model -> 640x480 screen)
    const scaleX = videoWidth / 320;
    const scaleY = videoHeight / 320;

    detections.forEach(det => {
        const [cx, cy, w, h] = det.box;
        const classId = det.classId;
        const label = CLASSES[classId];
        const color = COLORS[classId] || "#FFFFFF";

        // Convert center-based coords (cx, cy) to top-left (x, y) and scale up
        const x = (cx - w / 2) * scaleX;
        const y = (cy - h / 2) * scaleY;
        const width = w * scaleX;
        const height = h * scaleY;

        // Draw Box
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.strokeRect(x, y, width, height);

        // Draw Label Background
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.7;
        const textWidth = ctx.measureText(label).width;
        ctx.fillRect(x, y - 25, textWidth + 10, 25);

        // Draw Text
        ctx.globalAlpha = 1.0;
        ctx.fillStyle = "#000000";
        ctx.font = "18px Arial";
        ctx.fillText(label, x + 5, y - 5);


        if (det.probability > DETECTION_THRESHOLD) {
          // If it's a traffic light, attempt to read the light color
          if (det.classId === 0) {
            const colorName = getTrafficLightColor(video, x, y, width, height);
            let msg = `Warning: ${CLASSES[det.classId]} detected`;
            if (colorName === 'red') msg = `Warning: Traffic Light - Stop`;
            else if (colorName === 'yellow') msg = `Warning: Traffic Light - Caution`;
            else if (colorName === 'green') msg = `Traffic Light - Go`;
            speak(msg);
          } else {
            const label = CLASSES[det.classId];
            speak(`Warning: ${label} detected`);
          }
        }
    });
  };
  
    // Sample a small region inside the detection box and return 'red'|'yellow'|'green'|'unknown'
    const getTrafficLightColor = (video, x, y, width, height) => {
      try {
        // Create a small offscreen canvas to sample pixels
        const sampleSize = 10;
        const off = document.createElement('canvas');
        off.width = sampleSize;
        off.height = sampleSize;
        const c = off.getContext('2d');

        // Compute center of the detected box and draw a small area centered there
        const cx = Math.floor(x + width / 2);
        const cy = Math.floor(y + height / 2);

        // Draw region to the small canvas
        c.drawImage(video, cx - sampleSize/2, cy - sampleSize/2, sampleSize, sampleSize, 0, 0, sampleSize, sampleSize);
        const img = c.getImageData(0, 0, sampleSize, sampleSize).data;

        // Average RGB
        let r=0,g=0,b=0,count=0;
        for (let i=0;i<img.length;i+=4){
          r += img[i];
          g += img[i+1];
          b += img[i+2];
          count++;
        }
        r = r/count; g = g/count; b = b/count;

        // Simple heuristic to detect red/green/yellow
        if (r > 120 && r > g + 30 && r > b + 30) return 'red';
        if (g > 100 && g > r + 20 && g > b + 20) return 'green';
        if (r > 120 && g > 100 && Math.abs(r-g) < 60) return 'yellow';
        return 'unknown';
      } catch (e) {
        return 'unknown';
      }
    }
const speak = (text) => {
    // 1. Check if enough time has passed (e.g., 3 seconds)
    const now = Date.now();
    if (now - lastSpokenRef.current < 3000) return;

    // 2. Speak
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0; // Normal speed
    window.speechSynthesis.speak(utterance);

    // 3. Update time
    lastSpokenRef.current = now;
};
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#222' }}>
      <div style={{ position: "relative", width: 640, height: 480 }}>
        {!isLoaded && <h2 style={{color: 'white', position: 'absolute', zIndex: 10}}>Loading AI Model...</h2>}
        
        <Webcam
          ref={webcamRef}
          style={{ position: "absolute", top: 0, left: 0 }}
          width={640}
          height={480}
          videoConstraints={{ facingMode: "environment" }}
        />
        
        <canvas
          ref={canvasRef}
          width={640}
          height={480}
          style={{ position: "absolute", top: 0, left: 0 }}
        />
      </div>
    </div>
  );
};

export default App;