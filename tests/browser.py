"""Run against a disposable, manual-mode server. LIVE=1 tests a configured instance."""

from playwright.sync_api import sync_playwright
import os

url = os.getenv("SITE", "http://127.0.0.1:8045/")
live = bool(os.getenv("LIVE"))
sample = "backend/samples/00.jpg"
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    for width in [390] if live else [1280, 390]:
        p = browser.new_page(viewport=dict(width=width, height=844))
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("dialog", lambda d: d.accept())
        p.on(
            "response",
            lambda r: (
                print("HTTP", r.status, r.url.split("/")[-1])
                if r.status >= 400
                else None
            ),
        )
        p.set_default_timeout(75000 if live else 5300)

        def click(t):
            p.get_by_role("button", name=t, exact=True).first.click()

        def field(t, v):
            p.get_by_label(t, exact=True).first.fill(v)

        def shot(s):
            p.wait_for_timeout(320)
            print(s, width, flush=True)
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not errors, errors
            p.screenshot(path="/tmp/foundry-" + s + str(width) + ".png")

        def login(role, secret=None):
            p.get_by_text("Where do we start?").wait_for()
            p.goto(link)
            click(role)
            if secret:
                field("Your sign-in key", secret)
                click("Sign in")

        def upload():
            p.locator("input[type=file]").first.set_input_files([sample, sample])
            p.get_by_label("Remove angle").last.wait_for()
            click("Identify with AI" if live else "Continue")
            p.get_by_label("Item name", exact=True).wait_for()
            if live:
                assert p.get_by_label("Item name", exact=True).input_value()
            field("Item name", "Blue bottle")
            field("Identifying marks", "Yellow star")
            click("Continue")

        try:
            p.goto(url)
            shot("welcome")
            click("Create a workspace as admin")
            click("Single classroom")
            field("Name your workspace", "Maple • Class 5B")
            click("Continue")
            field("Who’s in charge?", "Anita")
            click("Continue")
            key = p.locator(".pass code").inner_text()
            click("Open my workspace")
            click("Add a student")
            link = p.url
            field("Student name", "Alex")
            click("Continue")
            click("Save student")
            click("Issue student key")
            student = p.locator(".pass code").inner_text()
            click("Register a belonging")
            p.locator(".roster button").first.click()
            shot("camera")
            upload()
            p.get_by_text("Private ownership question").click()
            field("Question", "What’s underneath?")
            field("Private answer", "green tape")
            click("Continue")
            click("Save to register")
            click("Print QR labels")
            p.locator(".tags img[src]").wait_for()
            p.emulate_media(media="print")
            assert p.locator(".tags").is_visible()
            p.emulate_media(media="screen")
            click("Close")
            shot("home")
            click("Sign out")
            login("Student / user", student)
            p.get_by_text("My belongings").wait_for()
            shot("student")
            p.locator(".route").first.click()
            click("Report this missing")
            click("Continue")
            click("Continue")
            click("Submit & compare")
            click("Done")
            click("Sign out")
            login("Guest · I found something")
            upload()
            field("Location (optional)", "Library")
            click("Continue")
            click("Continue")
            click("Submit & compare")
            p.get_by_text("Find recorded.").wait_for()
            shot("receipt")
            click("Done")
            login("Admin", key)
            p.get_by_text("Return an item").wait_for()
            p.locator(".book > .route").first.click()
            shot("match")
            click("Hold for Alex")
            p.get_by_text("Holding for Alex", exact=False).wait_for()
            click("Return this item")
            p.get_by_placeholder("Claim answer").fill("green tape")
            click("Check answer")
            click("Continue")
            click("Confirm return")
            p.get_by_text("Copy receipt").wait_for()
            shot("returned")
            click("Done")
            click("Menu")
            click("Settings")
            p.get_by_text("Data & backups").click()
            click("Delete this workspace")
            p.get_by_text("Where do we start?").wait_for()
            print("PASS", width, flush=True)
        except Exception as e:
            print("ERROR", errors, str(e)[:320], flush=True)
            p.screenshot(path="/tmp/foundry-error.png")
            raise
