from playwright.sync_api import sync_playwright

def run(playwright):
    browser = playwright.chromium.launch(headless=True)
    context = browser.new_context()
    page = context.new_page()

    # Listen for all console events and print them to the terminal
    page.on("console", lambda msg: print(f"BROWSER LOG: {msg.text}"))

    try:
        # 1. Navigate to the application
        print("Navigating to http://localhost:3000...")
        page.goto("http://localhost:3000", timeout=60000)
        print("Navigation complete.")

        # 2. Wait for a moment to let the page load
        print("Waiting for 5 seconds...")
        page.wait_for_timeout(5000)

        # 3. Print the page content for debugging
        print("--- PAGE HTML CONTENT ---")
        print(page.content())
        print("-------------------------")

        # 4. Take a screenshot for visual inspection
        print("Taking screenshot...")
        page.screenshot(path="jules-scratch/verification/debug_screenshot.png")
        print("Screenshot taken.")

    except Exception as e:
        print(f"An error occurred: {e}")
        page.screenshot(path="jules-scratch/verification/error_screenshot.png")
        raise

    finally:
        print("Closing browser.")
        browser.close()

with sync_playwright() as playwright:
    run(playwright)