import os
import glob
import xml.etree.ElementTree as ET
import shutil
import random

# --- UPDATED CONFIGURATION ---
# These are the 4 Standard Names the AI will learn
CLASSES = ["Traffic Light", "Stop", "Speedlimit", "Crosswalk"]

# This dictionary maps "What is in the XML" -> "What the AI needs"
NAME_MAPPING = {
    # The one you found
    "trafficlight": "Traffic Light",
    
    # Common variations just in case
    "Trafic Light": "Traffic Light",
    "Traffic Light": "Traffic Light",
    
    "stop": "Stop",
    "Stop": "Stop",
    
    "speedlimit": "Speedlimit",
    "Speedlimit": "Speedlimit",
    
    "crosswalk": "Crosswalk",
    "Crosswalk": "Crosswalk"
}
# -----------------------------

def convert_box(size, box):
    dw = 1./size[0]
    dh = 1./size[1]
    x = (box[0] + box[1])/2.0
    y = (box[2] + box[3])/2.0
    w = box[1] - box[0]
    h = box[3] - box[2]
    return (x*dw, y*dh, w*dw, h*dh)

def run():
    print("🚀 Starting Dataset Fixer (Attempt 2)...")

    # 1. Setup Folders
    base_dir = "datasets"
    if os.path.exists(base_dir):
        shutil.rmtree(base_dir) 
    
    for split in ['train', 'val']:
        os.makedirs(f"{base_dir}/{split}/images", exist_ok=True)
        os.makedirs(f"{base_dir}/{split}/labels", exist_ok=True)

    # 2. Map Images
    print("🔍 Scanning images...")
    image_map = {}
    supported_exts = ['.jpg', '.jpeg', '.png', '.bmp', '.webp']
    for f in os.listdir("images"):
        name, ext = os.path.splitext(f)
        if ext.lower() in supported_exts:
            image_map[name] = f

    # 3. Process XMLs
    xml_files = glob.glob("annotations/*.xml")
    random.shuffle(xml_files)
    split_idx = int(len(xml_files) * 0.8)
    
    count_success = 0
    
    print(f"🔍 Processing {len(xml_files)} XML files...")

    for i, xml_file in enumerate(xml_files):
        split = 'train' if i < split_idx else 'val'
        
        try:
            tree = ET.parse(xml_file)
            root = tree.getroot()
            
            # Find Image
            xml_name = os.path.splitext(os.path.basename(xml_file))[0]
            if xml_name not in image_map:
                continue # Skip if image missing
                
            img_filename = image_map[xml_name]
            
            # Get Size
            size = root.find('size')
            w = int(size.find('width').text)
            h = int(size.find('height').text)

            # Convert Objects
            yolo_lines = []
            for obj in root.iter('object'):
                raw_name = obj.find('name').text.strip()
                
                # Check Mapping
                final_name = raw_name
                if raw_name in NAME_MAPPING:
                    final_name = NAME_MAPPING[raw_name]
                
                if final_name in CLASSES:
                    cls_id = CLASSES.index(final_name)
                    xmlbox = obj.find('bndbox')
                    b = (float(xmlbox.find('xmin').text), float(xmlbox.find('xmax').text), 
                         float(xmlbox.find('ymin').text), float(xmlbox.find('ymax').text))
                    bb = convert_box((w,h), b)
                    yolo_lines.append(f"{cls_id} {bb[0]} {bb[1]} {bb[2]} {bb[3]}")
                else:
                    # Debug print to see if we missed any other weird names
                    if i < 5: print(f"   ⚠️ Ignored class: '{raw_name}' (Not in list)")

            if yolo_lines:
                shutil.copy(os.path.join("images", img_filename), f"{base_dir}/{split}/images/{img_filename}")
                with open(f"{base_dir}/{split}/labels/{xml_name}.txt", 'w') as f:
                    f.write('\n'.join(yolo_lines))
                count_success += 1

        except Exception as e:
            print(f"Error: {e}")

    print("-" * 30)
    print(f"✅ Prepared: {count_success} files")
    
    if count_success > 0:
        print("🚀 SUCCESS! Run 'python train.py' now.")
    else:
        print("❌ Still 0. Check the 'Ignored class' messages above.")

if __name__ == "__main__":
    run()