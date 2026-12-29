"""Validate sample workspace, manual edit, conversion, messages and backup."""

from playwright.sync_api import sync_playwright
import os

url = os.getenv("SITE", "http://127.0.0.1:8045/")
with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chrome")
    p = b.new_page(viewport=dict(width=1280, height=800))
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())
    p.on(
        "response",
        lambda r: print(r.status, r.url.split("/")[-1]) if r.status >= 400 else None,
    )
    p.set_default_timeout(60000 if os.getenv("LIVE") else 4000)

    def click(t):
        p.get_by_role("button", name=t, exact=True).first.click()

    def menu(t):
        click("Menu")
        click(t)

    p.goto(url)
    click("Try a sample class →")
    click("Open my workspace")
    p.locator(".book > .route").first.wait_for()
    p.wait_for_timeout(500)
    p.screenshot(path="/tmp/sample-class.png")
    print("Sample ready", flush=True)
    p.locator(".book > .route").first.click()
    click("Register as a new belonging")
    p.locator(".roster button").first.click()
    for i in range(3):
        click("Continue")
    click("Save to register")
    click("Done")
    menu("Messages")
    click("Continue")
    click("Prepare message")
    click("Mark sent")
    p.get_by_text("Marked sent", exact=False).first.wait_for()
    print("Message log OK", flush=True)
    menu("Settings")
    p.get_by_text("Data & backups").click()
    with p.expect_download() as info:
        click("Download full JSON backup")
    assert info.value.path().stat().st_size > 500
    menu("Belongings")
    click("People")
    p.locator(".record .line").first.click()
    click("Edit details")
    click("Continue")
    click("Save student")
    click("Done")
    assert not errors, errors
    menu("Settings")
    p.get_by_text("Data & backups").click()
    click("Delete this workspace")
    p.get_by_text("Where do we start?").wait_for()
    print("PASS sample")
