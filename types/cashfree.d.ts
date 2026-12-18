declare module "@cashfreepayments/cashfree-js" {
  export interface Cashfree {
    checkout: (options: {
      paymentSessionId: string;
      redirectTarget?: "_self" | "_blank" | "_modal";
    }) => Promise<unknown>;
    subscriptionsCheckout: (options: {
      subsSessionId: string;
      redirectTarget?: "_self" | "_blank" | "_modal";
    }) => Promise<unknown>;
  }

  export function load(options: {
    mode: "sandbox" | "production";
  }): Promise<Cashfree>;
}
