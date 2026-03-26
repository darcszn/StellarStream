# Implementation Plan: Toast Notifications

## Overview

Implement the StellarStream toast notification system in TypeScript/React. The work extends existing partial implementations in `frontend/lib/toast.tsx` and `frontend/components/toast-provider.tsx`, adds a new `StellarProvider` context for XDR interception, wires everything into `app/layout.tsx`, and adds CSS classes to `globals.css`.

## Tasks

- [ ] 1. Extend `frontend/lib/toast.tsx` with typed helpers and Toast_Component
  - [ ] 1.1 Implement `ToastOptions` interface and `Toast_Component` with glass-morphism styling
    - Add `ToastOptions` interface (`title`, `description?`, `txHash?`, `duration?`)
    - Implement `Toast_Component` with `backdrop-filter: blur(24px)`, semi-transparent background, variant-specific Glow_Border via CSS class, progress bar element, close button with `aria-label="Dismiss notification"`, and correct `role`/`aria-live` per variant
    - Implement `ViewOnStellarExpert` sub-component with correct `href`, `target="_blank"`, `rel="noopener noreferrer"`, and `aria-label`
    - Render variant-specific lucide-react icon (`CheckCircle2`, `XCircle`, `AlertCircle`, `Info`)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 2.8, 2.9, 5.1, 5.2, 5.3, 5.4, 6.1, 6.3_

  - [ ] 1.2 Implement `toast` helper object and `useToast` hook
    - Add `streamCreated(txHash)` — success variant, title "Stream Created Successfully", description "Your payment stream is now active", duration 6000ms
    - Add `withdrawalSuccess(amount, token, txHash)` — success variant, title "Withdrawal Complete", description `"{amount} {token} transferred successfully"`, duration 6000ms
    - Add `transactionFailed(reason?)` — error variant, title "Transaction Failed", description = reason or "Please try again", duration 6000ms
    - Add/extend `success()`, `error()`, `warning()`, `info()` with correct default durations (5000/6000/5000/4000ms)
    - Export `useToast()` returning the `toast` object
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

  - [ ]* 1.3 Write property tests for toast helpers (P1–P7, P13–P15)
    - **Property 1: Variant class determines visual identity** — `fc.constantFrom('success','error','warning','info')`
    - **Validates: Requirements 1.2, 1.4**
    - **Property 2: Variant-specific icon is always rendered** — `fc.constantFrom('success','error','warning','info')`
    - **Validates: Requirements 1.5**
    - **Property 3: streamCreated produces correct toast content** — `fc.string({ minLength: 1 })` for txHash
    - **Validates: Requirements 2.1**
    - **Property 4: withdrawalSuccess interpolates amount and token** — `fc.string()` × 3
    - **Validates: Requirements 2.2**
    - **Property 5: transactionFailed uses reason or default** — `fc.option(fc.string())`
    - **Validates: Requirements 2.3**
    - **Property 6: Generic helpers use correct variant and default duration** — `fc.record({ title: fc.string() })`
    - **Validates: Requirements 2.4, 2.5, 2.6, 2.7**
    - **Property 7: txHash presence determines Stellar.Expert link** — `fc.option(fc.string({ minLength: 1 }))`
    - **Validates: Requirements 2.8, 2.9**
    - **Property 13: ARIA roles and live regions match variant** — `fc.constantFrom('success','error','warning','info')`
    - **Validates: Requirements 5.1, 5.2, 5.4**
    - **Property 14: Close button is present and accessible** — `fc.constantFrom('success','error','warning','info')`
    - **Validates: Requirements 6.1, 6.2, 6.3**
    - **Property 15: Auto-dismiss removes toast after duration** — `fc.integer({ min: 1000, max: 10000 })`
    - **Validates: Requirements 6.4**
    - File: `frontend/__tests__/toast.test.tsx`

  - [ ]* 1.4 Write unit tests for toast helpers
    - Test close button keyboard activation (Enter/Space) dismisses toast
    - Test progress bar element is present in rendered toast output
    - Test `ViewOnStellarExpert` renders correct href and aria-label
    - File: `frontend/__tests__/toast.test.tsx`
    - _Requirements: 1.6, 2.8, 6.2_

- [ ] 2. Update `frontend/components/toast-provider.tsx`
  - [ ] 2.1 Configure `<Toaster />` with required props
    - Set `position="bottom-right"`, `gap={12}`, `expand={false}`, `toastOptions={{ unstyled: true }}`, `visibleToasts={3}`
    - _Requirements: 4.1, 4.2, 4.5_

  - [ ]* 2.2 Write property test for toast queue cap (P12)
    - **Property 12: Toast queue cap at 3** — `fc.integer({ min: 4, max: 20 })`
    - **Validates: Requirements 4.5**
    - File: `frontend/__tests__/toast-provider.test.tsx`

  - [ ]* 2.3 Write unit tests for ToastProvider
    - Test `<Toaster />` renders with correct `position`, `gap`, `expand`, and `unstyled` props
    - File: `frontend/__tests__/toast-provider.test.tsx`
    - _Requirements: 4.1, 4.2_

- [ ] 3. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 4. Create `frontend/lib/stellar-provider.tsx`
  - [ ] 4.1 Implement `StellarProvider` and `useStellar` hook
    - Define `TransactionType`, `WithdrawMeta`, and `StellarContextType` types
    - Implement `StellarProvider` with `isSubmitting` guard (returns early without network call or toast when already submitting)
    - Implement `submitTransaction(xdr, type, meta?)`: sign and submit via Freighter/xBull, dispatch `streamCreated` on `create_stream` success, `withdrawalSuccess` on `withdraw` success, `transactionFailed("Transaction rejected by user")` on wallet rejection, `transactionFailed("Network error — please check your connection")` on network error, `transactionFailed(humanReadableMessage)` on Stellar op error
    - Implement `xdrErrorToMessage(code)` utility mapping XDR result codes to human-readable strings with fallback `"Transaction failed — please try again"`
    - Export `useStellar()` returning `{ submitTransaction, isSubmitting, lastResult }`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8_

  - [ ]* 4.2 Write property tests for StellarProvider (P8–P11)
    - **Property 8: StellarProvider dispatches streamCreated on create_stream success** — `fc.string()` for XDR/txHash
    - **Validates: Requirements 3.2**
    - **Property 9: StellarProvider dispatches withdrawalSuccess on withdraw success** — `fc.record({ amount: fc.string(), token: fc.string(), txHash: fc.string() })`
    - **Validates: Requirements 3.3**
    - **Property 10: StellarProvider dispatches transactionFailed on any error** — `fc.constantFrom('rejection','network','stellar_op')`
    - **Validates: Requirements 3.4, 3.5, 3.8**
    - **Property 11: Duplicate submission prevention** — `fc.constantFrom('create_stream','withdraw','cancel_stream')`
    - **Validates: Requirements 3.7**
    - File: `frontend/__tests__/stellar-provider.test.tsx`

  - [ ]* 4.3 Write unit tests for StellarProvider
    - Test wallet rejection produces `transactionFailed("Transaction rejected by user")`
    - Test network unreachable produces `transactionFailed("Network error — please check your connection")`
    - Test `useStellar()` returns `{ submitTransaction, isSubmitting, lastResult }`
    - Mock `@stellar/freighter-api` and `window.xBull`
    - File: `frontend/__tests__/stellar-provider.test.tsx`
    - _Requirements: 3.4, 3.5, 3.6_

- [ ] 5. Add `.stellar-toast-*` CSS classes to `frontend/app/globals.css`
  - Add `.stellar-toast-success`, `.stellar-toast-error`, `.stellar-toast-warning`, `.stellar-toast-info` with correct Glow_Border `box-shadow` colors (`#00f5ff`, `#ff3b5c`, `#ffb300`, `#8a00ff`)
  - Add `.stellar-toast-progress` bar styles with linear depletion animation
  - Add responsive rule: at `max-width: 640px` toast expands to full width minus 32px horizontal margin
  - Add `@media (prefers-reduced-motion: reduce)` rule disabling slide-in and progress bar animations
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.6, 1.7, 1.8_

- [ ] 6. Wire providers into `frontend/app/layout.tsx`
  - Wrap page content with `<WalletProvider>` → `<StellarProvider>` → content
  - Place `<ToastProvider />` inside `<WalletProvider>` but outside `<StellarProvider>`
  - _Requirements: 4.3, 4.4_

- [ ] 7. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Property tests use fast-check with a minimum of 100 iterations each
- Each property test must include the comment `// Feature: toast-notifications, Property {N}: {property_text}`
- Mock `sonner`'s `toast.custom` to capture calls in tests; use `vi.useFakeTimers()` for duration tests
