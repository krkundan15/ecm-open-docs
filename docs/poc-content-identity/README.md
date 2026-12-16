# Can a file identify itself?

[Open the interactive study](index.html) · [Read the 11-page PDF](ContentDesk-Content-Identity.pdf) · [Compare pros and cons](index.html#tradeoffs) · [Inspect the private example](index.html#private)

**Recommendation.** Treat an exact revision and the claims made about it as one verifiable record. When creating a document, give its visible fields machine-readable meaning. When receiving a document, keep the native bytes unchanged and sign a description of them. Put the two in one file for exchange. Include sensitive relationships only in a protected, approved view.

The trade-off is easiest to see with two filings of one PDF. They have the same fingerprint. Each can have a different business identity. A recipient needs the signed filing or an authorised lookup to distinguish them. A bare file can remain ambiguous.

## Try it in two minutes

Open [index.html](index.html) directly in a current browser with Web Crypto. The examples work offline. Only the cited publications require the internet.

1. Select **HTML terms** and expand **Inspect the fields and SHA-256**. The signed anchor points to the visible value. In the native agreement, the text 60 occurs once.
2. Compare **Rename the file**, **Edit the content** and **Alter the filing ID**. The first preserves both checks. The next two break the digest and the signature respectively.
3. Select **Legacy PDF** and **Keep native file only**. Then try **WAV audio** and **WebM video**. An embedded source reference can survive separation from the package. It does not authenticate the filing.
4. Choose **File it twice**. Inspect the two signed descriptions. Each has its own filing ID and the same digest.
5. Open **Private data**. Try the example key, a wrong key and a changed byte. The browser builds a single temporary encrypted file in memory. The correct key restores the signed synthetic customer details and the exact PDF. The other two cases fail authentication.

## Reproduce the offline checks

Run from the project root with Node 24. No new packages, credentials, web server or cloud resources are needed.

```powershell
node docs/poc-content-identity/verify.mjs
node --test tests/poc-content-identity.test.mjs
node --test
```

The [independent verifier](verify.mjs) checks the four [sample packages](samples/) using the expected filing IDs and a pinned public key. Each package has two fields.

| Field | Representation | What to check |
| --- | --- | --- |
| `proof` | Compact [JSON Web Signature](https://www.rfc-editor.org/rfc/rfc7515.html) with ES256 | Verify the exact signing input, expected header, issuer, profile, filing, revision and assertion. |
| `content` | Base64url of the native file | Decode without opening it. Compare length and SHA-256 against the signed description. |

The browser includes these same samples, a second signed filing per original and a separately signed internal view of the PDF. The internal view is encrypted during the [private data experiment](index.html#private) using [JSON Web Encryption](https://www.rfc-editor.org/rfc/rfc7516.html) with a fresh, in-memory key. Its source data is deliberately fictional and visible in the HTML source. No private signing key is included. The [regression tests](../../tests/poc-content-identity.test.mjs) check consistency, ambiguity, field separation and tampering.

## Evidence and limits

On 16 December 2026, local Chrome checks exercised all seven changes for each of the four formats at 1440 × 940 and 390 × 844, including playback. Both layouts also passed the private-file checks. Layout checks included 320 and 768 pixel widths. The PDF contains the results and 28 external research links. The report separates local observations from proposed pilot targets.

The page recognises the known markers in these fixed samples. It does not parse arbitrary submissions or confirm that production editors retain those markers. The verifier assumes a trusted copy of the code and public key. A signature cannot validate the truth of an input or the current rights of its holder. No release gate, cloud resource, production store or application route changed.

For a pilot, start with the [statement and agreement workflows](../phase-2.md) and the [existing integrity contract](../architecture.md). Test cross-tool portability before adopting a production container. The pilot plan and decision criteria are in [Way forward](index.html#pilot).
