This is a critique of **KundliVed**. You asked for the weaknesses, the risks, and the unvarnished truth. Here is the assessment.

---

### 1. First-Impression & UX Weaknesses
*   **The "Transparency" Wall of Text:** A first-time mobile visitor is looking for a birth-data entry form, not a manifesto. By leading with radical transparency and engine specs, you are designing for other developers, not for a person worried about their *Sade Sati*. You risk losing the "average" user in the first 10 seconds to cognitive overload.
*   **Empty State Paralysis:** If the user lands on "Astrocartography" or "Matchmaking" before entering birth data, "Generate a chart first" is a dead-end UX. It requires the user to hunt for the input trigger. 
*   **The "Show Math" Nerd-Trap:** While honest, placing "Show Math & Source" on every card creates visual clutter. It signals "this might be wrong, look at my proof," rather than "this is the truth." It’s a defensive UI choice that undermines the "Expert" persona.
*   **Navigation Bloat:** A 56px sticky header plus a drawer plus five primary tabs on a 390px screen is claustrophobic. On mobile, the "More/Guides" tab often becomes a junk drawer where high-value features (like Rectification) go to die.

### 2. Product/Market Weaknesses (vs. Incumbents)
*   **The Persistence Gap:** AstroSage and Prokerala allow users to save 100+ profiles. Your "no server storage" is a privacy win but a **utility failure**. If a user has to re-enter their birth time, longitude, and latitude (down to the second/arc-minute for your "precision" engine) every time they return, they will leave for an app that remembers their family members’ data.
*   **SEO Suicide:** A pure WASM SPA on a `.pages.dev` subdomain is invisible to Google. AstroSage ranks because it has millions of static pages for "Aries Daily Horoscope" or "Shani Dev Mantra." You have zero indexable content for long-tail keywords. You aren't a website; you're a local calculator.
*   **The Language Moat:** Incumbents support Tamil, Telugu, Bengali, and Marathi. By sticking to EN/HI, you ignore 60% of the active Vedic astrology market in South India, where the demand for precision (your USP) is highest.

### 3. Trust & Credibility Risks
*   **The "Sangam" Gimmick:** You claim radical transparency, then offer a "computed cross-system synthesis." This is an inherent contradiction. Synthesis in astrology is subjective. By automating it, you’ve created a "Black Box" while claiming to have no black boxes. Unless the "Sangam" logic is as public as the Swiss Ephemeris code, it's a gimmick that smells like AI-generated fluff.
*   **The Benchmark Backfire:** Disclosing a +0.17° lagna offset against Drik Panchang is brave, but to a layperson, "Drik Panchang" is the gold standard. If your numbers don't match the app they've used for a decade, they won't think *you* are more accurate; they will think your app is broken.
*   **The "Cloud Cross-Check" Redundancy:** A thin API cross-checking a local WASM result sounds like "security theater." If the WASM is the Swiss Ephemeris, it shouldn't need a 0.01° tolerance check. This suggests you don't trust your own WASM implementation, which breeds user doubt.

### 4. Astrology-Domain Risks
*   **Brand Dilution (The "Kitchen Sink" Problem):** You lead with "Swiss Ephemeris/Precision Vedic," but then include Palmistry and Numerology. To a serious Jyotishi, including "Lo Shu Square" and "Palmistry Guides" on a high-precision Kundli site is like putting a "Co-Star" horoscope on a NASA orbital mechanics calculator. It cheapens the "Vedic" authority.
*   **The Sunrise Conflict:** Using disc-center/no-refraction is mathematically "pure" but traditionally "wrong" for 90% of practitioners who use the top-limb/refraction-adjusted sunrise for *Tithi* and *Vara* calculation. You are choosing "Scientific Truth" over "Lineage Truth," which will alienate traditionalists.
*   **Lal Kitab Limits:** Omitting the 120-year Varshphal grid because it's "unverifiable" is intellectually honest but a product failure. Lal Kitab practitioners *only* use that grid for remedies. Offering a Lal Kitab module without it is like offering a car without wheels because "tires wear out."

### 5. Content & Language Risks
*   **The "Plain Language" Trap:** "8 blocks of plain language" generated from chart facts often lead to "The Paradox of Interpretation." Block 1 says "Mars in 1st makes you aggressive." Block 4 says "Moon in 4th makes you peaceful." Without a human-level synthesis, the user is left more confused than before.
*   **Hindi Technicality:** If your Hindi toggle uses standard dictionary terms for "Cuspal Interlinks" or "Ayanamsa," it will be unreadable to the average Hindi speaker. If it uses "Bazaar Hindi," it loses the "Expert" tone.

### 6. Technical & SEO Weaknesses
*   **The WASM Cold Start:** Swiss Ephemeris WASM is heavy. On a 3G connection in a Tier-3 Indian city, your "Performance 90" (tested on a high-end dev machine) will drop to a 40. The user will see a white screen and bounce before the first planet is even calculated.
*   **Single Point of Failure:** By running everything in the browser, you are at the mercy of the user's hardware. Low-end Android phones (the bulk of the Indian market) may struggle with the "1,700-check battery" or complex Shadbala calculations, leading to browser crashes.

### 7. Accessibility & Inclusivity
*   **Visual-Only Astrology:** Astrology is visual (the grid). If your charts are SVGs without deep ARIA-labelling for every planet-house-sign relationship, the site is 100% inaccessible to the visually impaired, regardless of your Lighthouse score.
*   **The "Parchment" Contrast:** "Parchment & Kumkum" themes often fail WCAG contrast ratios for text-heavy sections. Ensure your "Expert" site isn't unreadable for people with aging eyes.

---

### The 5 Most Important Fixes (Ranked)

1.  **The Persistence Fix:**
    *   **Problem:** No saved charts = zero retention.
    *   **Fix:** Implement **LocalDevice Storage (IndexedDB)** for profiles. No server needed, privacy maintained, but the user's data is there when they return.
2.  **The Identity Fix:**
    *   **Problem:** Palmistry and Numerology dilute the "Scientific Vedic" brand.
    *   **Fix:** Move these to a "Related Arts" sub-menu or a separate domain. Keep the core UI focused on the high-precision engine to maintain authority.
3.  **The SEO/Discovery Fix:**
    *   **Problem:** SPAs don't rank.
    *   **Fix:** Use a framework like **Next.js or SvelteKit** to pre-render static "Guide" pages and "Daily Rashifal" pages. The calculator can stay WASM, but the content must be crawlable.
4.  **The "Sangam" Disclosure:**
    *   **Problem:** The "Sangam" synthesis feels like a gimmick.
    *   **Fix:** Add a "Synthesis Logic" toggle. Show exactly which rules triggered the "convergence." If Mars is in 8th in D1 and Rahu is in 8th in Lal Kitab, *show the link*.
5.  **The Onboarding Funnel:**
    *   **Problem:** Manifesto-heavy Hero section.
    *   **Fix:** Reduce Hero text by 70%. Move the "Birth Data Input" to the absolute top. Let the transparency be a "Learn More" or a footer badge, not a barrier to entry.

### 3 Things NOT to Change (The Moats)
1.  **The AGPL-3.0 / Public Repo:** This is your biggest differentiator. In an industry of "secret formulas," being open-source is your only shield against "just another astrology site" claims.
2.  **The "No Gemstone Sales" Policy:** This immediately puts you in the top 1% of trustworthy sites. Never compromise this for revenue.
3.  **The "Show Math" Panels:** While they need to be less "loud" in the UI, they are your "Proof of Work." Keep them for the power users and skeptics.