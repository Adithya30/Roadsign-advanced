from ultralytics import YOLO
import os

if __name__ == '__main__':
    # 1. Load the model
    # We use 'yolov8n.pt' which downloads automatically
    model = YOLO('yolov8n.pt') 

    # 2. Train
    # We use absolute path for 'data' to be 100% safe against path errors
    current_dir = os.path.dirname(os.path.abspath(__file__))
    yaml_path = os.path.join(current_dir, 'data.yaml')

    print(f"Training using config at: {yaml_path}")

    # Train the model
    results = model.train(
        data=yaml_path,
        epochs=50,
        imgsz=320,    # Keep small for web performance
        batch=16,
        workers=2     # Lower workers for Windows/Local setups to prevent freezing
    )

    # 3. Export to ONNX
    print("Exporting to ONNX...")
    success = model.export(format='onnx')
    print("Export complete!")