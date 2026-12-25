# CampusFind AI — School Lost & Found Detector

Built for the **Sarvam Year-End Hackathon** (Open Initiative Track).

## Idea
Schools lose dozens of identical items (water bottles, lunchboxes, blazers, textbooks) every day. **CampusFind AI** lets students scan their belongings at the start of the school year into a structured database, and lets staff/students match found items in seconds using photo + voice notes in Indian languages.

## Sarvam AI Stack
- **Sarvam 105B** (`sarvam-105b`): Structured item profiling, owner ranking, and claim verification Q&A
- **Saaras** (`saaras:v4`): Voice-note reporting in Indian languages / Hinglish
- **Sarvam Vision**: Handwriting & name-tag OCR on labels, notebooks, and bottles
- **Mayura & Bulbul**: Multilingual parent/student alerts

## Setup
```bash
pip install -r requirements.txt
export SARVAM_API_KEY="your-indus-api-key"
python main.py
```
