# Design Document: Toast Notifications

## Overview

This document describes the technical design for the StellarStream toast notification system. The system provides a custom `Toast` component with glass-morphism styling (backdrop-blur + Glow border) that integrates with the `sonner` library for toast lifecycle management. A `StellarProvider` context intercepts XDR transaction results from Freighter/xBull wallets and automatically dispatches typed toast notifications without requiring call-site boilerplate.

The existing codebase already has a partial implementation in `frontend/lib/toast.tsx`, `frontend/components/toast-provider.tsx`, and `frontend/lib/wallet-context.tsx`. This design formalizes and extends that work into a complete, testable system.

---

## Architecture

The system is composed of four layers:

```mermaid
graph TD
    A[app/layout.tsx] --> B[WalletProvider]
    B --> C[StellarProvider]
    C --> D[Page Content]
    A --> E[ToastProvider]
    E --> F[sonner Toaster]
    F --> G[Toast_Component CSS]

    C -->|submitTransaction| H[Stellar Network / Wallet]
    H -->|XDR Result| C
    C -->|useToast helpers| I[toast lib]
    I -->|sonner.custom| F
```

**Data flow for a transaction:**
1. A component calls `useStellar().submitTransaction(xdr, type)`.
2. `StellarProvider` submits the XDR to the wallet (Freighter/xBull).
3. On success/failure, `StellarProvider` calls the appropriate `useToast()` helper.
4. The helper calls `sonner.custom()` with a rendered `Toast_Component`.
5. `sonner` manages the queue, stacking, and auto-dismiss lifecycle.
6. CSS in `globals.css` handles all visual styling, animations, and accessibility.

---

## Components and Interfaces

### `frontend/lib/toast.tsx` — Toast helpers

The `toast` object exposes typed helper functions. The `useToast` hook wraps this object for React component consumption.

```typescript
// Existing — extend with withdrawalSuccess alias per requirements
export const toast = {
  success(options: ToastOptions): void
  error(options: ToastOptions): void
  warning(options: Omit<ToastOptions, 'txHash'>): void
  info(options: Omit<ToastOptions, 'txHash'>): void
  streamCreated(txHash: string): void
  withdrawalSuccess(amount: string, token: string, txHash: string): void
  transactionFailed(reason?: string): void
}

export function useToast() {
  return toast
}
```

The `ViewOnStellarExpert` sub-component renders the explorer link:

```typescript
function ViewOnStellarExpert({ txHash }: { txHash: string }) {
  // renders <a href="https://stellar.expert/explorer/public/tx/{txHash}"
  //   target="_blank" rel="noopener noreferrer"
  //   aria-label="View transaction on Stellar.Expert (opens in new tab)" />
}
```

Each `sonner.custom()` call renders a `<div>` with:
- `role="status"` (success/warning/info) or `role="alert"` (error)
- `aria-live="polite"` (success/warning/info) or `aria-live="assertive"` (error)
- A close button with `aria-label="Dismiss notification"`
- A `.stellar-toast-progress` bar element
- The variant-specific lucide-react icon

### `frontend/components/toast-provider.tsx` — Toaster mount

```typescript
export function ToastProvider() {
  return (
    <Toaster
      position="bottom-right"
      gap={12}
      expand={false}
      toastOptions={{ unstyled: true }}
    />
  )
}
```

`unstyled={true}` delegates all visual control to the `.stellar-toast-*` CSS classes in `globals.css`.

### `frontend/lib/stellar-provider.tsx` — XDR interception (new file)

```typescript
export type TransactionType = "create_stream" | "withdraw" | "cancel_stream"

export interface WithdrawMeta {
  amount: string
  token: string
}

export interface StellarContextType {
  submitTransaction(
    xdr: string,
    type: TransactionType,
    meta?: WithdrawMeta
  ): Promise<{ txHash: string }>
  isSubmitting: boolean
  lastResult: { txHash: string } | null
}

export function StellarProvider({ children }: { children: React.ReactNode })
export function useStellar(): StellarContextType
```

`submitTransaction` internally:
1. Guards against duplicate submissions (`isSubmitting` check).
2. Calls the wallet SDK to sign and submit the XDR.
3. On success: dispatches `streamCreated` or `withdrawalSuccess` based on `type`.
4. On wallet rejection: dispatches `transactionFailed("Transaction rejected by user")`.
5. On network error: dispatches `transactionFailed("Network error — please check your connection")`.
6. On other Stellar error: dispatches `transactionFailed(humanReadableMessage)`.

### `frontend/app/layout.tsx` — Provider tree

```tsx
<WalletProvider>
  <StellarProvider>
    <Nav />
    <main>{children}</main>
    <Footer />
  </StellarProvider>
  <ToastProvider />
</WalletProvider>
```

`ToastProvider` is placed outside `StellarProvider` but inside `WalletProvider` so the `<Toaster />` is always mounted regardless of Stellar context state.

---

## Data Models

### `ToastOptions`

```typescript
interface ToastOptions {
  title: string
  description?: string
  txHash?: string
  duration?: number
}
```

### `TransactionType`

```typescript
type TransactionType = "create_stream" | "withdraw" | "cancel_stream"
```

### `WithdrawMeta`

```typescript
interface WithdrawMeta {
  amount: string   // formatted display string, e.g. "100.00"
  token: string    // token symbol, e.g. "USDC"
}
```

### `StellarContextType`

```typescript
interface StellarContextType {
  submitTransaction(xdr: string, type: TransactionType, meta?: WithdrawMeta): Promise<{ txHash: string }>
  isSubmitting: boolean
  lastResult: { txHash: string } | null
}
```

### Toast Variant Color Map

| Variant   | Glow color  | Hex       | ARIA role |
|-----------|-------------|-----------|-----------|
| `success` | Cyan        | `#00f5ff` | `status`  |
| `error`   | Red         | `#ff3b5c` | `alert`   |
| `warning` | Amber       | `#ffb300` | `status`  |
| `info`    | Violet      | `#8a00ff` | `status`  |

### Default Durations

| Helper              | Default duration |
|---------------------|-----------------|
| `success()`         | 5000ms          |
| `error()`           | 6000ms          |
| `warning()`         | 5000ms          |
| `info()`            | 4000ms          |
| `streamCreated()`   | 6000ms          |
| `withdrawalSuccess()` | 6000ms        |
| `transactionFailed()` | 6000ms        |

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Variant class determines visual identity

*For any* toast variant (`success`, `error`, `warning`, `info`), the rendered toast element must carry the CSS class `stellar-toast-{variant}`, ensuring the correct Glow border color and icon background are applied.

**Validates: Requirements 1.2, 1.4**

---

### Property 2: Variant-specific icon is always rendered

*For any* toast variant, the rendered toast must contain exactly the correct lucide-react icon component: `CheckCircle2` for `success`, `XCircle` for `error`, `AlertCircle` for `warning`, and `Info` for `info`.

**Validates: Requirements 1.5**

---

### Property 3: streamCreated produces correct toast content

*For any* non-empty `txHash` string, calling `toast.streamCreated(txHash)` must produce a `success`-variant toast with title `"Stream Created Successfully"`, description `"Your payment stream is now active"`, a Stellar.Expert link pointing to `https://stellar.expert/explorer/public/tx/{txHash}`, and a duration of 6000ms.

**Validates: Requirements 2.1**

---

### Property 4: withdrawalSuccess interpolates amount and token

*For any* `amount` string, `token` string, and `txHash` string, calling `toast.withdrawalSuccess(amount, token, txHash)` must produce a `success`-variant toast with title `"Withdrawal Complete"`, description `"{amount} {token} transferred successfully"`, a Stellar.Expert link for the txHash, and a duration of 6000ms.

**Validates: Requirements 2.2**

---

### Property 5: transactionFailed uses reason or default

*For any* optional `reason` string, calling `toast.transactionFailed(reason)` must produce an `error`-variant toast with title `"Transaction Failed"`, description equal to `reason` when provided or `"Please try again"` when `reason` is `undefined`, and a duration of 6000ms.

**Validates: Requirements 2.3**

---

### Property 6: Generic helpers use correct variant and default duration

*For any* call to `toast.success()`, `toast.error()`, `toast.warning()`, or `toast.info()` with a valid options object, the resulting toast must use the provided `title`, `description`, and `duration` when supplied, and fall back to the variant's default duration (5000ms for success/warning, 6000ms for error, 4000ms for info) when `duration` is omitted.

**Validates: Requirements 2.4, 2.5, 2.6, 2.7**

---

### Property 7: txHash presence determines Stellar.Expert link

*For any* toast options object, if `txHash` is a non-empty string then the rendered toast must contain an anchor element with `href="https://stellar.expert/explorer/public/tx/{txHash}"`, `target="_blank"`, and `aria-label="View transaction on Stellar.Expert (opens in new tab)"`. If `txHash` is absent or undefined, no such anchor element must be present.

**Validates: Requirements 2.8, 2.9**

---

### Property 8: StellarProvider dispatches streamCreated on create_stream success

*For any* valid XDR string submitted with `type: "create_stream"` that results in a successful Stellar transaction, `submitTransaction` must invoke `toast.streamCreated` with the confirmed transaction hash exactly once.

**Validates: Requirements 3.2**

---

### Property 9: StellarProvider dispatches withdrawalSuccess on withdraw success

*For any* valid XDR string submitted with `type: "withdraw"` and accompanying `WithdrawMeta`, a successful transaction must invoke `toast.withdrawalSuccess(meta.amount, meta.token, txHash)` exactly once.

**Validates: Requirements 3.3**

---

### Property 10: StellarProvider dispatches transactionFailed on any error

*For any* XDR submission that results in a Stellar network error, wallet rejection, or network unreachability, `submitTransaction` must invoke `toast.transactionFailed` with a non-empty human-readable message string.

**Validates: Requirements 3.4, 3.5, 3.8**

---

### Property 11: Duplicate submission prevention

*For any* transaction type, if `isSubmitting` is `true` when `submitTransaction` is called, the second call must not submit to the network and must not trigger any toast notification.

**Validates: Requirements 3.7**

---

### Property 12: Toast queue cap at 3

*For any* sequence of more than 3 simultaneous toast calls, at most 3 toasts must be visible in the DOM at any given time, with remaining toasts queued for display after the oldest dismisses.

**Validates: Requirements 4.5**

---

### Property 13: ARIA roles and live regions match variant

*For any* toast variant, the rendered toast container must have `role="status"` and `aria-live="polite"` for `success`, `warning`, and `info` variants, and `role="alert"` and `aria-live="assertive"` for the `error` variant.

**Validates: Requirements 5.1, 5.2, 5.4**

---

### Property 14: Close button is present and accessible

*For any* rendered toast, a button element with `aria-label="Dismiss notification"` must be present, and activating it (click or keyboard Enter/Space) must remove the toast from the DOM.

**Validates: Requirements 6.1, 6.2, 6.3**

---

### Property 15: Auto-dismiss removes toast after duration

*For any* toast with a given duration, after that duration elapses the toast must no longer be present in the DOM.

**Validates: Requirements 6.4**

---

## Error Handling

### Wallet errors

| Scenario | Detection | Toast dispatched |
|---|---|---|
| User cancels in wallet UI | Wallet SDK throws with rejection code | `transactionFailed("Transaction rejected by user")` |
| Wallet not installed | `window.xBull` undefined / Freighter not connected | `transactionFailed("Wallet not found — please install Freighter or xBull")` |
| Network unreachable | Fetch/axios network error | `transactionFailed("Network error — please check your connection")` |
| Stellar op error | XDR result code non-SUCCESS | `transactionFailed(humanReadableXdrMessage)` |

### XDR error code mapping

Stellar XDR result codes are mapped to human-readable strings in a `xdrErrorToMessage(code: string): string` utility. Unknown codes fall back to `"Transaction failed — please try again"`.

### Duplicate submission guard

`StellarProvider` tracks `isSubmitting` per-provider (not per-type). Any call to `submitTransaction` while `isSubmitting === true` returns early without network activity or toast side effects.

### Toast queue overflow

`sonner` handles queue management natively. The `<Toaster />` is configured with a `visibleToasts` prop set to `3`. Excess toasts are held in sonner's internal queue and displayed as slots free up.

---

## Testing Strategy

### Dual approach

Both unit tests and property-based tests are required. They are complementary:
- Unit tests cover specific examples, integration points, and edge cases.
- Property tests verify universal correctness across randomized inputs.

### Property-based testing library

Use **fast-check** (`npm install --save-dev fast-check`) for TypeScript/React property-based testing. Each property test runs a minimum of **100 iterations**.

Each property test must be tagged with a comment in this format:
```
// Feature: toast-notifications, Property {N}: {property_text}
```

### Property test mapping

| Design Property | Test file | fast-check arbitraries |
|---|---|---|
| P1: Variant class | `toast.test.tsx` | `fc.constantFrom('success','error','warning','info')` |
| P2: Variant icon | `toast.test.tsx` | `fc.constantFrom(...)` |
| P3: streamCreated content | `toast.test.tsx` | `fc.string({ minLength: 1 })` for txHash |
| P4: withdrawalSuccess interpolation | `toast.test.tsx` | `fc.string()` × 3 |
| P5: transactionFailed reason | `toast.test.tsx` | `fc.option(fc.string())` |
| P6: Generic helpers default duration | `toast.test.tsx` | `fc.record({ title: fc.string() })` |
| P7: txHash link presence | `toast.test.tsx` | `fc.option(fc.string({ minLength: 1 }))` |
| P8: streamCreated dispatch | `stellar-provider.test.tsx` | `fc.string()` for XDR/txHash |
| P9: withdrawalSuccess dispatch | `stellar-provider.test.tsx` | `fc.record(...)` |
| P10: transactionFailed on error | `stellar-provider.test.tsx` | `fc.constantFrom(errorTypes)` |
| P11: Duplicate submission guard | `stellar-provider.test.tsx` | `fc.constantFrom(transactionTypes)` |
| P12: Queue cap | `toast-provider.test.tsx` | `fc.integer({ min: 4, max: 20 })` |
| P13: ARIA roles | `toast.test.tsx` | `fc.constantFrom(variants)` |
| P14: Close button | `toast.test.tsx` | `fc.constantFrom(variants)` |
| P15: Auto-dismiss | `toast.test.tsx` | `fc.integer({ min: 1000, max: 10000 })` for duration |

### Unit tests

Unit tests (using **Vitest** + **React Testing Library**) cover:

- `ToastProvider` renders `<Toaster />` with correct props (`position`, `gap`, `expand`, `unstyled`)
- `useStellar()` hook returns `{ submitTransaction, isSubmitting, lastResult }`
- Wallet rejection produces `transactionFailed("Transaction rejected by user")` (specific message)
- Network unreachable produces `transactionFailed("Network error — please check your connection")`
- Progress bar element is present in rendered toast output
- Close button keyboard activation (Enter/Space) dismisses toast

### Test file locations

```
frontend/
  __tests__/
    toast.test.tsx              # Toast component + useToast helpers
    toast-provider.test.tsx     # ToastProvider configuration + queue cap
    stellar-provider.test.tsx   # StellarProvider XDR interception
```

### Mocking strategy

- Mock `sonner`'s `toast.custom` to capture calls and inspect arguments.
- Mock `@stellar/freighter-api` and `window.xBull` for wallet interaction tests.
- Use `vi.useFakeTimers()` for auto-dismiss duration tests.
- Use `@testing-library/user-event` for keyboard interaction tests.
