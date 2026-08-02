from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "index.html").read_text(encoding="utf-8")
ROUTES = [
    "dashboard", "projects", "demand", "delivery", "capacity", "releases",
    "customers", "customer-notes", "commitments", "raid", "decisions", "disruptions",
    "reports", "admin", "subscription"
]

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("console", lambda m: errors.append(f"console:{m.type}:{m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror:{e}"))
    page.set_content(HTML, wait_until="load")
    page.wait_for_timeout(250)

    for route in ROUTES:
        page.locator(f'#nav [data-route="{route}"]').click()
        page.wait_for_timeout(25)
        assert page.evaluate("location.hash") == f"#{route}"
        assert len(page.locator("#app").inner_html()) > 500

    # Project create/read/update/delete
    page.locator('#nav [data-route="projects"]').click()
    page.locator('[data-action="add"][data-entity="projects"]').click()
    page.locator('input[name="code"]').fill("TEST-001")
    page.locator('input[name="name"]').fill("Prototype Validation Project")
    page.locator('select[name="customer"]').select_option(label="Internal Product")
    page.locator('select[name="status"]').select_option(label="Planned")
    page.locator('select[name="priority"]').select_option(label="P2")
    page.locator('select[name="rag"]').select_option(label="Green")
    page.locator('[data-action="save-form"]').click()
    assert "Prototype Validation Project" in page.locator("#app").inner_text()

    row = page.locator("tr", has_text="Prototype Validation Project")
    row.locator('[data-action="view-project"]').click()
    assert page.locator("#app").inner_text().count("Prototype Validation Project") >= 2

    row = page.locator("tr", has_text="Prototype Validation Project")
    row.locator('[data-action="edit"]').click()
    page.locator('input[name="name"]').fill("Prototype Validation Project Updated")
    page.locator('[data-action="save-form"]').click()
    assert "Prototype Validation Project Updated" in page.locator("#app").inner_text()

    page.on("dialog", lambda d: d.accept())
    row = page.locator("tr", has_text="Prototype Validation Project Updated")
    row.locator('[data-action="delete"]').click()
    page.wait_for_timeout(50)
    assert "Prototype Validation Project Updated" not in page.locator("#app").inner_text()

    # Linked project record creation
    page.locator('[data-action="view-project"]').first.click()
    project_id = page.locator('[data-action="add-linked"][data-entity="roadmap"]').get_attribute("data-project")
    page.locator('[data-action="add-linked"][data-entity="roadmap"]').click()
    assert page.locator('select[name="projectId"]').input_value() == project_id
    page.locator('textarea[name="title"]').fill("Linked project demand validation")
    page.locator('select[name="customer"]').select_option(label="Atlantis Bahamas")
    page.locator('select[name="planning"]').select_option(label="Unplanned")
    page.locator('[data-action="save-form"]').click()
    assert "Linked project demand validation" in page.locator("#app").inner_text()


    # Customer note intake, comments, single copy and role permissions
    page.locator('#nav [data-route="customer-notes"]').click()
    assert "Customer Notes" in page.locator("#app").inner_text()
    page.locator('[data-action="add-customer-note"]').click()
    page.locator('select[name="customerId"]').select_option("CUS-007")
    page.locator('input[name="title"]').fill("Validation customer note")
    page.locator('select[name="category"]').select_option(label="Requirement")
    page.locator('textarea[name="details"]').fill("Original validation note must remain after roadmap copy.")
    page.locator('select[name="priority"]').select_option("P1")
    page.locator('select[name="status"]').select_option(label="Ready for Roadmap")
    page.locator('[data-action="save-form"]').click()
    note_row = page.locator("tr", has_text="Validation customer note")
    assert note_row.count() == 1
    note_row.locator('[data-action="view-note"]').first.click()
    page.locator("#noteCommentText").fill("Validation comment history")
    page.locator('[data-action="add-note-comment"]').click()
    assert "Validation comment history" in page.locator("#modalBody").inner_text()
    page.locator('[data-action="close-modal"]').click()
    note_row = page.locator("tr", has_text="Validation customer note")
    note_row.locator('[data-action="move-note-roadmap"]').click()
    page.wait_for_timeout(25)
    note_row = page.locator("tr", has_text="Validation customer note")
    assert "Moved to Roadmap" in note_row.inner_text()
    assert "1 comment" in note_row.inner_text()
    note_row.locator('[data-action="open-roadmap-copy"]').click()
    assert "Validation customer note" in page.locator("#app").inner_text()
    assert page.locator("tr", has_text="Validation customer note").locator('[data-action="view-note"]').count() == 1

    # Bulk copy two original note records
    page.locator('#nav [data-route="customer-notes"]').click()
    for note_title in [
        "Cruise-line users need pricing rules visible before reservation confirmation",
        "Reservation report should include selected special meal information"
    ]:
        page.locator("tr", has_text=note_title).locator("[data-note-select]").check()
    bulk_button = page.locator('[data-action="move-selected-notes"]')
    assert "(2)" in bulk_button.inner_text()
    bulk_button.click()
    for note_title in [
        "Cruise-line users need pricing rules visible before reservation confirmation",
        "Reservation report should include selected special meal information"
    ]:
        assert "Moved to Roadmap" in page.locator("tr", has_text=note_title).inner_text()

    # PMO may capture notes but only PO/BA may move them to roadmap
    page.locator("#roleSelector").select_option("PMO")
    assert page.locator('[data-action="move-note-roadmap"]').first.is_disabled()
    page.locator("#roleSelector").select_option("BA")

    # Theme and viewport checks
    page.locator("#themeToggle").click()
    assert page.locator("html").get_attribute("data-theme") == "dark"
    overflow_desktop = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
    assert not overflow_desktop

    page.set_viewport_size({"width": 390, "height": 844})
    page.locator("#mobileMenu").click()
    assert "sidebar-open" in (page.locator("body").get_attribute("class") or "")
    page.locator('#nav [data-route="projects"]').click()
    assert page.evaluate("location.hash") == "#projects"

    assert not errors, errors
    print("PASS: 15 navigation routes")
    print("PASS: project create/read/update/delete")
    print("PASS: project-linked demand creation")
    print("PASS: customer notes CRUD, comments and single/bulk roadmap copy")
    print("PASS: PO/BA roadmap move permission")
    print("PASS: light/dark theme switching")
    print("PASS: desktop and mobile navigation")
    print("PASS: no console or page errors")
    browser.close()
