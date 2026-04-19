import os
import requests
from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_pymongo import PyMongo
from transformers import pipeline
from PIL import Image
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

app.config["MONGO_URI"] = os.getenv("MONGO_URI", "mongodb://localhost:27017/flagged_content_db")
mongo = PyMongo(app)

MODEL = "jy46604790/Fake-News-Bert-Detect"
clf = pipeline("text-classification", model=MODEL, tokenizer=MODEL)


image_model = pipeline("image-classification", model="dima806/deepfake_vs_real_image_detection")


def clean_text(text):
    return text.strip()

def predict_news(text):
    text = clean_text(text)
    result = clf(text, truncation=True, padding=True, max_length=512)[0]
    label = result['label']
    return "Content is True (Real News)" if label == "LABEL_1" else "Content is Fake"


GOOGLE_FACT_CHECK_API_KEY = os.getenv("GOOGLE_FACT_CHECK_API_KEY")

def check_fact(api_query):
    if not GOOGLE_FACT_CHECK_API_KEY:
        app.logger.warning("GOOGLE_FACT_CHECK_API_KEY is not set — skipping fact check")
        return []

    google_url = f"https://factchecktools.googleapis.com/v1alpha1/claims:search?query={api_query}&key={GOOGLE_FACT_CHECK_API_KEY}"
    
    try:
        response = requests.get(google_url, timeout=10)
        response.raise_for_status()
        data = response.json()

        sources = []
        if "claims" in data and data["claims"]:
            for claim in data["claims"]:
                for review in claim.get("claimReview", []):
                    sources.append({
                        "claim": claim.get("text", "No claim text available"),
                        "source": review.get("publisher", {}).get("name", "Unknown Source"),
                        "url": review.get("url", ""),
                        "rating": review.get("textualRating", "Unverified"),
                        "review_date": review.get("reviewDate", "Unknown Date")
                    })
        return sources
    except requests.exceptions.RequestException as e:
        print(f"Error with API request: {e}")
        return []


@app.route('/predict', methods=['POST'])
def predict():
    text = request.json.get('text')
    prediction = predict_news(text)
    return jsonify({"result": prediction})

@app.route('/analyze', methods=['POST'])
def analyze():
    try:
        data = request.json
        text = data.get('text')
        if not text:
            return jsonify({"error": "No text provided"}), 400
        
        model_result = predict_news(text)
        fact_check_result = check_fact(text)

        return jsonify({'result': model_result, 'sources': fact_check_result if fact_check_result else "No fact check data available"})
    except Exception as e:
        app.logger.error(f"Error processing request: {str(e)}", exc_info=True)
        return jsonify({"error": "Internal Server Error"}), 500

@app.route('/flag', methods=['POST'])
def flag_content():
    try:
    
        data = request.json
        print("Received data:", data)

        text = data.get("text_result", "").strip() if data.get("text_result") else None  
        label = data.get("image_result", "").strip() if data.get("image_result") else None  
        feedback = data.get("selected_radio", "").strip() if data.get("selected_radio") else None  

        if not feedback or (not text and not label):
            print(f"Invalid data: {text} or {label}")
            return jsonify({"error": "Both text or image results are required"}), 400

    
        flagged_content = {
            "text_result": text,  
            "image_result": label, 
            "feedback": feedback
        }
        mongo.db.flagged_content.insert_one(flagged_content)

        return jsonify({"message": "Content flagged successfully"}), 200
    except Exception as e:
        app.logger.error(f"Error in flagging content: {str(e)}", exc_info=True)
        return jsonify({"error": str(e)}), 500




@app.route('/classify_image', methods=['POST'])
def classify_image():
    try:
        if 'image' not in request.files:
            return jsonify({"error": "No image provided"}), 400

        image_file = request.files['image']
        image = Image.open(image_file.stream)

        result = image_model(image)

        image_classification_label = result[0]['label']
        fact_check_result = check_fact(image_classification_label)

        return jsonify({
            "classifications": result,
            "fact_check": fact_check_result if fact_check_result else "No fact check data available"
        })

    except Exception as e:
        app.logger.error(f"Error processing image: {str(e)}", exc_info=True)
        return jsonify({"error": "Internal Server Error"}), 500

if __name__ == '__main__':
    app.run(debug=True)
