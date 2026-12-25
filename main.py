import os
from sarvamai import SarvamAI

client = SarvamAI(
    api_subscription_key=os.environ.get("SARVAM_API_KEY", "YOUR_SARVAM_API_KEY")
)


def extract_item_profile(raw_description: str) -> str:
    """Use Sarvam 105B to structure a found-item description for matching."""
    response = client.chat.completions(
        model="sarvam-105b",
        messages=[
            {
                "role": "system",
                "content": (
                    "Extract structured JSON fields from a lost/found school item description: "
                    "item_type, color, brand, distinguishing_marks, name_tag, location."
                ),
            },
            {"role": "user", "content": raw_description},
        ],
        temperature=0.2,
        max_tokens=300,
    )
    return response.choices[0].message.content


def transcribe_voice_report(audio_path: str) -> str:
    """Use Saaras v4 to transcribe a campus voice note in any Indian language."""
    with open(audio_path, "rb") as audio_file:
        response = client.speech_to_text.transcribe(
            file=audio_file,
            model="saaras:v4",
            mode="transcribe",
        )
    return response


if __name__ == "__main__":
    sample_report = (
        "Blue Milton water bottle with a Batman sticker on the cap, "
        "name 'Aarav 7B' written with marker, found near the basketball court."
    )
    print("Structured Item Profile:")
    print(extract_item_profile(sample_report))
