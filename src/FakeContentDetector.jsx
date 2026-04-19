import React, { useState, useRef } from "react";
import "./styles.css";

const FakeContentDetector = () => {
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");
  const [factCheckExplanation, setFactCheckExplanation] = useState("");
  // eslint-disable-next-line 
  const [imageClassification, setImageClassification] = useState(null);
  const [imageResult, setImageResult] = useState("");
  const [imageResultClass, setImageResultClass] = useState("");
  const [imageUploaded, setImageUploaded] = useState(false);
  const [selectedRadio, setSelectedRadio] = useState("");
  const [imageFactCheckExplanation, setImageFactCheckExplanation] = useState("");
  const fileInputRef = useRef(null);

  const handleAnalyze = async () => {
    setSelectedRadio("");
    setImageResult("");
    setImageResultClass("");
    setImageUploaded(false);
    setImageFactCheckExplanation("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    setImageClassification(null);

    if (!inputText.trim()) {
      setResult("Please enter text to analyze.");
      return;
    }

    setLoading(true);
    setResult("");
    setFactCheckExplanation("");

    try {
      const response = await fetch("http://127.0.0.1:5000/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: inputText }),
      });

      const data = await response.json();
      setResult(data.result === "Content is Fake" ? "Content is Fake" : "Content is True");

      if (data.result === "Content is Fake" && Array.isArray(data.sources) && data.sources.length > 0) {
        setFactCheckExplanation(data.sources);
      } else {
        setFactCheckExplanation("No fact-check information available.");
      }
    } catch (error) {
      console.error("Error:", error);
      setResult("Failed to connect to the server.");
    }

    setLoading(false);
  };

  const handleImageUpload = async (event) => {
    setSelectedRadio("");
    setResult(""); 
    setFactCheckExplanation(""); 
    setImageUploaded(true); 
    setInputText(""); 
    
    const formData = new FormData();
    formData.append("image", event.target.files[0]);

    setLoading(true);

    try {
      const response = await fetch("http://127.0.0.1:5000/classify_image", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      setImageClassification(data.classifications);

      if (data.classifications?.[0]) {
        setImageResult(data.classifications[0].label === "Fake" ? "Image is False" : "Image is True");
        setImageResultClass(data.classifications[0].label === "Fake" ? "fake" : "true");
      } else {
        setImageResult("No result available for image.");
      }

      setImageFactCheckExplanation("No fact-check information available.");
    } catch (error) {
      console.error("Error:", error);
      setImageResult("Failed to classify the image.");
      setImageResultClass("");
      setImageFactCheckExplanation("No fact-check information available.");
    }

    setLoading(false);
  };

  const handleSubmitResults = async () => {

    console.log("Text Result:", result);
    console.log("Image Result:", imageResult);
    console.log("Explanation:", factCheckExplanation);
    console.log("Selected Radio Button:", selectedRadio);


    if ((!result && !imageResult) || !selectedRadio) {
        alert("Please make sure both results are filled out, and a selection is made.");
        return;
    }

    
    const data = {
        text_result: result || null, 
        image_result: imageResult || null,  
        explanation: factCheckExplanation || "",  
        selected_radio: selectedRadio,
    };

    try {
        const response = await fetch("http://127.0.0.1:5000/flag", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data),
        });

        const responseData = await response.json();
        console.log(responseData);  

        if (response.ok) {
            alert("Results submitted successfully.");
        } else {
            alert("Failed to submit results.");
        }
    } catch (error) {
        console.error("Error:", error);
        alert("Failed to submit results.");
    }
};



  const handleRadioChange = (event) => {
    setSelectedRadio(event.target.value);
  };

  return (
    <div className="detector-container">
      <div className="card">
        <h2>Fake Content Detection</h2>

        <div className="input-container">
          <textarea
            className="textarea"
            placeholder="Enter text..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
          <div className="action-buttons">
            <button className="button" onClick={handleAnalyze} disabled={loading}>
              {loading ? "Analyzing..." : "Analyze"}
            </button>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              ref={fileInputRef}
              disabled={loading}
              className="file-input"
            />
          </div>
        </div>

        {result && <div className={`result ${result === "Content is Fake" ? "fake" : "true"}`}>{result}</div>}

        {factCheckExplanation && Array.isArray(factCheckExplanation) && factCheckExplanation.length > 0 ? (
          <div className="fact-check-explanation">
            {factCheckExplanation.map((source, index) => (
              <div key={index}>
                <p><strong>Claim:</strong> {source.claim}</p>
                <p><strong>Verified by:</strong> {source.source}</p>
                {source.url && <p><a href={source.url} target="_blank" rel="noopener noreferrer">Read more</a></p>}
              </div>
            ))}
          </div>
        ) : (
          factCheckExplanation && typeof factCheckExplanation === "string" && (
            <div className="fact-check-explanation">{factCheckExplanation}</div>
          )
        )}

        {imageUploaded && imageResult && (
          <div className={`image-classification ${imageResultClass}`}>{imageResult}</div>
        )}

        {imageFactCheckExplanation && (
          <div className="fact-check-explanation">
            <p>{imageFactCheckExplanation}</p>
          </div>
        )}

        {(result || imageResult) && (
          <div className="radio-buttons">
            <label>
              <input type="radio" name="result" value="True" checked={selectedRadio === "True"} onChange={handleRadioChange} />
              Content should be True
            </label>
            <label>
              <input type="radio" name="result" value="False" checked={selectedRadio === "False"} onChange={handleRadioChange} />
              Content should be False
            </label>
          </div>
        )}

        {(result || imageResult) && (
          <button className="button grey-button" onClick={handleSubmitResults}>
            Submit Results
          </button>
        )}
      </div>
    </div>
  );
};

export default FakeContentDetector;
