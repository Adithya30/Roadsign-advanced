import os
import glob
import xml.etree.ElementTree as ET
import shutil
import random

# --- CONFIGURATION ---
# The classes you listed earlier
CLASSES = ["Traffic Light", "Stop", "Speedlimit", "Crosswalk"]

# Fixes for common spelling mistakes in datasets
NAME_MAPPING = {
    "Trafic Light": "Traffic Light",
    "Traffic Light": "Traffic Light",
    "Stop": "Stop",
    "Speedlimit": "Speedlimit",
    "Crosswalk": "Crosswalk"
}
# ---------------------

def convert_box(size, box):
    dw = 1./size[0]
    dh = 1./size[1]
    x = (box[0] + box[1])/2.0
    y = (box[2] + box[3])/2.0
    w = box[1] - box[0]
    h = box[3] - box[2]
    return (x*dw, y*dh, w*dw, h*dh)

def run():
    # 1. Create the destination folders
    base_dir = "datasets"
    for split in ['train', 'val']:
        os.makedirs(f"{base_dir}/{split}/images", exist_ok=True)
        os.makedirs(f"{base_dir}/{split}/labels", exist_ok=True)

    # 2. Find all XML files in your 'annotations' folder
    xml_files = glob.glob("annotations/*.xml")
    if not xml_files:
        print("Error: No XML files found in 'annotations/' folder!")
        return

    random.shuffle(xml_files)
    split_idx = int(len(xml_files) * 0.8) # 80% Train, 20% Val

    print(f"Found {len(xml_files)} files. Converting...")

    for i, xml_file in enumerate(xml_files):
        # Determine if this goes to Train or Val
        split = 'train' if i < split_idx else 'val'
        
        # Read XML
        tree = ET.parse(xml_file)
        root = tree.getroot()
        
        # Get image size
        size = root.find('size')
        w = int(size.find('width').text)
        h = int(size.find('height').text)

        # 3. Find the matching image in the 'images' folder
        # We assume the filename is the same (e.g., road_123.xml -> road_123.png)
        filename_no_ext = os.path.basename(xml_file).rsplit('.', 1)[0]
        
        # Check for PNG or JPG
        img_path = f"images/{filename_no_ext}.png"
        if not os.path.exists(img_path):
            img_path = f"images/{filename_no_ext}.jpg"
        
        if not os.path.exists(img_path):
            print(f"Skipping: Image not found for {xml_file}")
            continue

        # 4. Convert Labels
        yolo_lines = []
        for obj in root.iter('object'):
            cls_name = obj.find('name').text.strip()
            
            # Clean up class name
            if cls_name in NAME_MAPPING:
                cls_name = NAME_MAPPING[cls_name]
            
            if cls_name not in CLASSES:
                continue
                
            cls_id = CLASSES.index(cls_name)
            xmlbox = obj.find('bndbox')
            b = (float(xmlbox.find('xmin').text), float(xmlbox.find('xmax').text), 
                 float(xmlbox.find('ymin').text), float(xmlbox.find('ymax').text))
            
            # Convert to YOLO format
            bb = convert_box((w,h), b)
            yolo_lines.append(f"{cls_id} {bb[0]} {bb[1]} {bb[2]} {bb[3]}")

        # 5. Save Files
        if yolo_lines:
            # Copy the image to the new dataset folder
            shutil.copy(img_path, f"{base_dir}/{split}/images/{os.path.basename(img_path)}")
            
            # Save the text label file
            txt_filename = filename_no_ext + ".txt"
            with open(f"{base_dir}/{split}/labels/{txt_filename}", 'w') as f:
                f.write('\n'.join(yolo_lines))

    print("Success! Your data is ready in the 'datasets' folder.")

if __name__ == "__main__":
    run()