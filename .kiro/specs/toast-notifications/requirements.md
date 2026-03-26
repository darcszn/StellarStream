# Requirements Document

## Introduction

This feature standardizes toast notifications for the StellarStream frontend — a Next.js/React app built on the Stellar/Soroban blockchain. The goal is a custom `Toast` component with backdrop-blur and a "Glow" border, covering three canonical notification types: Stream Created, Withdrawal Success, and Transaction Failed. The `StellarProvider` context wraps the app and intercepts all XDR transaction results from Freighter/xBull wallets, automatically dispatching the correct toast variant without requiring call-site boilerplate.

The existing codebase already has a partial `sonner`-based toast setup (`frontend/lib/toast.tsx`, `frontend/components/toast-provider.tsx`) and a `WalletProvider` (`frontend/lib/wallet-context.tsx`). This spec formalizes and extends that work into a complete, testable system.

## Glossary

- **Toast**: A transient, non-blocking UI notification that appears in the bottom-right corner of the viewport and auto-dismisses after a configurable duration.
- **Toast_Component**: The custom React component (`<Toast />`) that renders a single notification with backdrop-blur and a Glow border.
- **Toast_System**: The complete notification subsystem, including `Toast_Component`, `ToastProvider`, and the `useToast` hook.
- **ToastProvider**: The React context provider that mounts the `<Toaster />` (sonner) and exposes the `useToast` hook to the component tree.
- **useToast**: A React hook that returns typed helper functions (`streamCreated`, `withdrawalSuccess`, `transactionFailed`, `success`, `error`, `info`, `warning`).
- **StellarProvider**: A React context provider that wraps the app, subscribes to XDR transaction results from the wallet layer, and dispatches toast notifications automatically.
- **XDR_Result**: A Stellar transaction envelope result returned by Freighter or xBull after a transaction is submitted, containing a status (`SUCCESS` or `FAILED`) and an optional transaction hash.
- **Glow_Border**: A CSS box-shadow effect applied to `Toast_Component` that emits a colored outer glow matching the toast variant (cyan for success, red for error, violet for info/cancelled).
- **Backdrop_Blur**: A `backdrop-filter: blur(24px)` CSS property applied to `Toast_Component` to create a frosted-glass appearance over the page content.
- **Stream_Created**: A success-variant toast triggered when a Soroban `create_stream` transaction is confirmed on-chain.
- **Withdrawal_Success**: A success-variant toast triggered when a Soroban `withdraw` transaction is confirmed, displaying the withdrawn amount and token symbol.
- **Transaction_Failed**: An error-variant toast triggered when any Soroban transaction returns a failed XDR result or the wallet rejects the request.
- **txHash**: A Stellar transaction hash string used to construct a deep-link to Stellar.Expert explorer.
- **Stellar_Expert_Link**: An anchor element linking to `https://stellar.expert/explorer/public/tx/{txHash}` that opens in a new tab.
- **Duration**: The number of milliseconds a toast remains visible before auto-dismissing.
- **Variant**: One of four toast types — `success`, `error`, `warning`, `info` — each with distinct Glow_Border color and icon.

---

## Requirements

### Requirement 1: Toast Component Visual Design

**User Story:** As a user, I want toast notifications to match the StellarStream glass-morphism design language, so that notifications feel native to the app rather than generic.

#### Acceptance Criteria

1. THE Toast_Component SHALL render with `backdrop-filter: blur(24px)` applied to its background layer.
2. THE Toast_Component SHALL render a Glow_Border using `box-shadow` with a colored outer glow that matches the active Variant (cyan `#00f5ff` for `success`, red `#ff3b5c` for `error`, amber `#ffb300` for `warning`, violet `#8a00ff` for `info`).
3. THE Toast_Component SHALL render a semi-transparent dark background of `rgba(10, 10, 20, 0.85)` behind the blurred content.
4. THE Toast_Component SHALL render a border of `1px solid` with opacity matching the active Variant color at 25% alpha.
5. THE Toast_Component SHALL render a variant-specific icon (CheckCircle2 for `success`, XCircle for `error`, AlertCircle for `warning`, Info for `info`) from the `lucide-react` library.
6. THE Toast_Component SHALL render a progress bar at the bottom edge that depletes linearly over the Duration and disappears when the toast dismisses.
7. WHEN the viewport width is 640px or less, THE Toast_Component SHALL expand to fill the available horizontal width minus 32px of total horizontal margin.
8. WHERE the user has enabled `prefers-reduced-motion`, THE Toast_Component SHALL render without slide-in animation and without the progress bar animation.

---

### Requirement 2: Toast Notification Types

**User Story:** As a developer, I want typed helper functions for each notification scenario, so that I can trigger the correct toast with minimal boilerplate.

#### Acceptance Criteria

1. WHEN `useToast().streamCreated(txHash)` is called, THE Toast_System SHALL display a `success`-variant toast with title "Stream Created Successfully", description "Your payment stream is now active", a Stellar_Expert_Link for the provided txHash, and a Duration of 6000ms.
2. WHEN `useToast().withdrawalSuccess(amount, token, txHash)` is called, THE Toast_System SHALL display a `success`-variant toast with title "Withdrawal Complete", description `"{amount} {token} transferred successfully"`, a Stellar_Expert_Link for the provided txHash, and a Duration of 6000ms.
3. WHEN `useToast().transactionFailed(reason?)` is called, THE Toast_System SHALL display an `error`-variant toast with title "Transaction Failed", description equal to the provided `reason` string or "Please try again" if `reason` is undefined, and a Duration of 6000ms.
4. WHEN `useToast().success({ title, description?, txHash?, duration? })` is called, THE Toast_System SHALL display a `success`-variant toast with the provided values and a default Duration of 5000ms when `duration` is not provided.
5. WHEN `useToast().error({ title, description?, txHash?, duration? })` is called, THE Toast_System SHALL display an `error`-variant toast with the provided values and a default Duration of 6000ms when `duration` is not provided.
6. WHEN `useToast().warning({ title, description?, duration? })` is called, THE Toast_System SHALL display a `warning`-variant toast with the provided values and a default Duration of 5000ms when `duration` is not provided.
7. WHEN `useToast().info({ title, description?, duration? })` is called, THE Toast_System SHALL display an `info`-variant toast with the provided values and a default Duration of 4000ms when `duration` is not provided.
8. WHEN a toast includes a txHash, THE Toast_Component SHALL render a Stellar_Expert_Link that opens `https://stellar.expert/explorer/public/tx/{txHash}` in a new browser tab.
9. IF a txHash is not provided to a toast helper, THEN THE Toast_Component SHALL render without a Stellar_Expert_Link.

---

### Requirement 3: StellarProvider XDR Interception

**User Story:** As a developer, I want the StellarProvider to automatically catch all XDR transaction results, so that I don't need to manually call toast helpers at every transaction call-site.

#### Acceptance Criteria

1. THE StellarProvider SHALL expose a `submitTransaction(xdr: string, type: TransactionType)` function that submits the XDR to the Stellar network and returns the transaction result.
2. WHEN `submitTransaction` is called with `type: "create_stream"` and the transaction succeeds, THE StellarProvider SHALL automatically call `useToast().streamCreated(txHash)` with the confirmed transaction hash.
3. WHEN `submitTransaction` is called with `type: "withdraw"` and the transaction succeeds, THE StellarProvider SHALL automatically call `useToast().withdrawalSuccess(amount, token, txHash)` using metadata passed alongside the XDR.
4. WHEN `submitTransaction` is called and the transaction fails with a Stellar network error, THE StellarProvider SHALL automatically call `useToast().transactionFailed(errorMessage)` with a human-readable error message derived from the XDR result code.
5. WHEN `submitTransaction` is called and the wallet rejects the request (user cancels), THE StellarProvider SHALL automatically call `useToast().transactionFailed("Transaction rejected by user")`.
6. THE StellarProvider SHALL expose a `useStellar` hook that returns `{ submitTransaction, isSubmitting, lastResult }`.
7. WHILE `isSubmitting` is true, THE StellarProvider SHALL prevent duplicate submissions of the same transaction type.
8. IF the Stellar network is unreachable during `submitTransaction`, THEN THE StellarProvider SHALL automatically call `useToast().transactionFailed("Network error — please check your connection")`.

---

### Requirement 4: ToastProvider Integration

**User Story:** As a developer, I want the ToastProvider to be mounted once at the app root, so that toasts are available throughout the entire component tree.

#### Acceptance Criteria

1. THE ToastProvider SHALL mount the sonner `<Toaster />` component with `position="bottom-right"`, `gap={12}`, and `expand={false}`.
2. THE ToastProvider SHALL configure the `<Toaster />` with `unstyled={true}` so that all visual styling is controlled exclusively by the `Toast_Component` CSS classes.
3. THE ToastProvider SHALL be rendered inside the `WalletProvider` in `app/layout.tsx` so that wallet state is accessible to toast callbacks.
4. THE StellarProvider SHALL be rendered as a child of `WalletProvider` and a parent of page content in `app/layout.tsx`.
5. WHEN more than 3 toasts are queued simultaneously, THE ToastProvider SHALL display a maximum of 3 toasts and queue the remainder for display after the oldest toast dismisses.

---

### Requirement 5: Accessibility

**User Story:** As a user relying on assistive technology, I want toast notifications to be announced by screen readers, so that I receive the same information as sighted users.

#### Acceptance Criteria

1. THE Toast_Component SHALL render with `role="status"` for `success`, `warning`, and `info` variants so that screen readers announce the notification without interrupting the user.
2. THE Toast_Component SHALL render with `role="alert"` for the `error` variant so that screen readers immediately announce the failure.
3. THE Stellar_Expert_Link SHALL include `aria-label="View transaction on Stellar.Expert (opens in new tab)"` to describe the link destination to screen reader users.
4. THE Toast_Component SHALL include `aria-live="polite"` on the content container for non-error variants and `aria-live="assertive"` for the `error` variant.

---

### Requirement 6: Toast Dismissal

**User Story:** As a user, I want to be able to dismiss a toast manually before it auto-dismisses, so that I can clear notifications at my own pace.

#### Acceptance Criteria

1. THE Toast_Component SHALL render a close button (X icon) in the top-right corner that dismisses the toast when clicked.
2. WHEN the close button is activated via keyboard (Enter or Space), THE Toast_Component SHALL dismiss the toast.
3. THE close button SHALL include `aria-label="Dismiss notification"` for screen reader users.
4. WHEN a toast auto-dismisses after its Duration, THE Toast_System SHALL remove the toast from the DOM without requiring user interaction.
