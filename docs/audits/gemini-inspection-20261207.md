# KundliVed — Gemini Inspection (raw)

**Date:** 2026-12-07 · **Model:** gemini-3-flash-preview (via custom.gemini-cli credential flow, one-off script, maxOutputTokens 24576)
**Method:** the live text of 11 pages was fetched from https://kundlived.pages.dev (home, /nakshatra/ashwini/, /rashi/aries/, /widget/, /developers/, /daily/, /calendar/, /share/libra-virgo/, /about/, /privacy/, /press/) and supplied to the model with current site facts and the owner's deliberate-exclusions list. Page text was truncated at 7,000 chars per page during fetching — two findings in this review trace to that truncation and are marked as artifacts in the verification pass (see the Step 3 verified list in the round report). Raw model output below, unedited.

---

This critique is based strictly on the provided text for **KundliVed** (redesign date 7 Dec 2026).

### 1. Page-by-Page Mistakes & Flaws

#### HOME PAGE
*   **SEO (Meta Description):** The description is **237 characters**, far exceeding the ~155-character limit. It will be truncated mid-sentence in search results, losing the "birth data never leaves your device" USP.
*   **UX/Wording:** The text says "I’m not sure of the exact birth time" followed by "Time sensitivity: ... KundliVed calculates with 12:00 PM." It is unclear if 12:00 PM is a *requirement* or an *automatic fallback*.
*   **Inconsistent Language:** The UI uses "Hissa 1," "Hissa 2," and "Teeno ka Sangam." These are Urdu/Hindi terms embedded in the English interface. While thematic, "Teeno ka Sangam" is not translated or explained for a global English user.
*   **Technical Truncation:** The text ends abruptly: "The k". This suggests a rendering error or incomplete content delivery in the "Graha Cards" section.

#### NAKSHATRA-ASHWINI
*   **Precision vs. Presentation:** The site claims "radical transparency" and "precision," yet defines the span as "0.00° to 13.33°." In Vedic astrology, 13.33° is a rounding error. It should be **13°20’**. Using decimals for arc-minutes undermines the "expert" branding.
*   **Broken Syntax:** "The associations printed for Ashwini — the twin horsemen... — are the tradition's own characterisations..." This sentence is a grammatical wreck; the subject ("associations") is separated from its verb by a redundant definition that repeats the first paragraph word-for-word.
*   **Content Duplication:** The "Traditional associations" paragraph is a literal copy-paste of the first paragraph. This is lazy filler.
*   **Logic Error (Krittika):** Under "The nakshatras in Aries," it lists "Krittika: padas 1–1." This notation is confusing. It should state "Pada 1 only" or "1st Quarter." "1–1" looks like a range error.

#### RASHI-ARIES
*   **SEO (Meta Description):** 163 characters. Still over the limit.
*   **Internal Link Risk:** The page links to "Aries rashifal." If these 12 specific pages don't exist (they aren't in the "Static generated content" list), this is a **404-trap** or a misleading link to a generic calculator.
*   **Inconsistent Facts:** The "Quick facts" table lists "Ashwini, Bharani, Krittika" as being "inside" Aries. It fails to mention Krittika is only partially inside until the user scrolls down to the second table. This is a "fact-at-a-glance" failure.

#### WIDGET / DEVELOPERS
*   **SEO (Meta Descriptions):** Both are over 165 characters.
*   **Developer Confusion:** The Developers page mentions "GET /api/panchang/{city}.json" for **40 cities**, but then mentions a "v1 API" for **26 cities**. A developer needs to know *which* 26 are in the v1 set without trial and error.
*   **UX Flaw:** The widget preview lists 40 cities in a flat list. On mobile, this is a massive, exhausting scroll. It needs a search-select or categorized grouping.

#### DAILY (Panchang Post)
*   **Translation Failure:** The Hindi section ("आज का पोस्ट") contains "Monday, 7 December 2026." A "dictionary-first" site should translate the date to Hindi (सोमवार, ७ दिसंबर २०२६). 
*   **Incomplete Localization:** "Yoga: Atiganda · Karana: Vishti" remains in English script within the Hindi block. This makes the "copy text" button useless for a Hindi-speaking social media user.

#### CALENDAR
*   **SEO (Meta Description):** 170 characters. Too long.
*   **UX/Clarity:** It mentions ".ics download" and "JSON" as separate links but doesn't explain that the JSON is for devs while the ICS is for users. A layperson might click JSON and be confused by the raw code.

---

### 2. Cross-Page Inconsistencies

*   **Terminology Drift:** The site oscillates between **"Panchang"** (Widget/API/Daily pages) and **"Panchanga"** (Home/About/Footer). Pick one and stick to it.
*   **Feature Claims:** The "Press" page claims the site covers **"16 varga charts"** and **"seven dasha systems."** However, the Home page text only shows D1/D9 and Vimshottari Mahadasha. If the other 15 vargas and 6 dashas are "collapsed," the text provided doesn't prove they exist, making the Press page look like it's over-promising.
*   **Ayanamsa Naming:** The Home page lists "Lahiri (Chitrapaksha)," but the API and Nakshatra pages just say "Lahiri." 
*   **City Counts:** The Widget page says 40 cities; the Developers page says 40 for v2 and 26 for v1. This creates a "tier" system that isn't clearly explained.

---

### 3. SEO Critique

*   **Meta Description Length:** This is a site-wide failure. Almost every page exceeds 155 characters. Google will truncate your "Privacy" and "No-ads" claims, which are your primary competitive advantages.
*   **H1 Consistency:** The Rashi page title is "Aries Rashi — Lord, Element, Nakshatras & Meaning," but the H1 is just "Aries Rashi." This is acceptable, but the meta-description repeats the title exactly, which is a missed opportunity for secondary keywords.
*   **Noindex on Share Pages:** Using `noindex,follow` on the 144 share pages is a smart move to avoid thin content penalties, but the "1200x630 preview image" mentioned in the brief is not referenced in the text—ensure the `og:image` tags actually point to these generated images.

---

### 4. Top Improvements (Ranked)

1.  **Fix the Hindi "Daily" Post:** Translate the Yoga, Karana, and Date into Hindi script. Currently, the "Hindi" post is 40% English, which looks unprofessional to the target audience.
2.  **Standardize "Panchang":** Remove the trailing 'a' from all instances of "Panchanga" to match the "Panchang Widget" and "Daily Panchang" branding.
3.  **Correct the Nakshatra Span:** Change "13.33°" to **"13°20’"** across all 27 nakshatra pages. If you claim to be a "Precision" tool, use the correct sexagesimal notation of the tradition.
4.  **Meta Description Audit:** Trim all meta descriptions to **150 characters**. Ensure the "No-signup / No-ads" claim appears in the first 100 characters.
5.  **Clarify "Krittika 1–1":** Change the notation for partial nakshatras in the Rashi pages. Use "Pada 1 only" instead of "1–1" to avoid looking like a data-entry typo.
6.  **Fix the Ashwini "Traditional Associations" Paragraph:** Rewrite the second paragraph so it doesn't verbatim repeat the first. Use it to explain *why* the Ashvins matter (e.g., "In practical muhurta, this translates to...").
7.  **Developer API Index:** On the `/developers/` page, explicitly list the 26 cities supported by the v1 API so users don't have to check the `index.json` to see if their city is "old" or "new."