"use client";

import {
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Lock,
  MapPin,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
  ShoppingBag,
  Truck,
  ArrowRight,
  Clock,
} from "lucide-react";

import { useCustomerPrasadCart } from "@/hooks/temple/prasad/usePrasad";
import { useDeliveryAddresses } from "@/hooks/temple/address/useAddresses";
import { usePrasadOrders } from "@/hooks/temple/order/useOrders";
import { openCashfreeSandboxCheckout } from "@/services/temple/cashfree.service";
import { safeSessionStorageSet } from "@/utils/donationValidation";
import { validateCreatePrasadOrderResult } from "@/utils/prasadOrderValidation";
import { DeliveryAddress } from "@/models/temple/address.model";

interface CheckoutDisplayItem {
  id: string | number;
  productId: number;
  name: string;
  image: string;
  weight: string;
  price: number;
  quantity: number;
}

type PaymentMethod = "upi" | "card" | "cod";

interface ServerOrderResponse {
  orderId?: string | number;
  orderNumber?: string | number;
  totalAmount?: number;
  createdAt?: string;
  paymentSessionId?: string | null;
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function normalizePhone(value?: string) {
  return value ? value.replace(/\D/g, "").slice(-10) : "";
}

function formatPrice(value: number) {
  return value.toLocaleString("en-IN");
}

const SHELL = "min-h-[100dvh] bg-[#faf6ef] lg:ml-[92px] lg:w-[calc(100%-92px)]";

const CARD =
  "rounded-3xl border border-[#eadfce] bg-white p-5 shadow-[0_8px_30px_rgba(74,42,15,0.045)] sm:p-6";

const INPUT =
  "h-12 w-full rounded-xl border border-[#e8ddce] bg-[#fffdfa] px-4 text-sm font-medium text-[#392c24] outline-none transition-all placeholder:text-[#b0a69b] focus:border-[#a71919] focus:bg-white focus:ring-4 focus:ring-[#a71919]/10";

export default function CheckoutPage() {
  const router = useRouter();

  const {
    cart: apiCart,
    isLoading: apiCartLoading,
    clearCart,
    updateQuantity,
  } = useCustomerPrasadCart() as ReturnType<typeof useCustomerPrasadCart> & {
    updateQuantity?: (
      cartItemId: string | number,
      quantity: number,
    ) => Promise<void> | void;
  };

  const {
    addresses: savedAddresses,
    createAddress,
    updateAddress,
  } = useDeliveryAddresses();

  const { createOrder } = usePrasadOrders();

  // Form states

  const [selectedAddressId, setSelectedAddressId] = useState<number | "new">(
    "new",
  );

  const [saveThisAddress, setSaveThisAddress] = useState(true);
  const [customerComment, setCustomerComment] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);

  // Apply saved address

  const applySavedAddress = useCallback((addr: DeliveryAddress) => {
    setFullName(addr.recipientName || "");
    setPhone(normalizePhone(addr.phoneNumber));
    setEmail(addr.email || "");
    setAddress(addr.fullAddress || "");
    setLandmark(addr.landmark || "");
    setCity(addr.city || "");
    setState(addr.state || "");
    setPincode(addr.pincode || "");
  }, []);

  useEffect(() => {
    if (savedAddresses?.length > 0) {
      const defaultAddress =
        savedAddresses.find((a) => a.isDefault) || savedAddresses[0];

      setSelectedAddressId(defaultAddress.id);
      applySavedAddress(defaultAddress);
    } else {
      setSelectedAddressId("new");
    }
  }, [savedAddresses, applySavedAddress]);

  // Prevent background scrolling

  useEffect(() => {
    if (!isOrderModalOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOrderModalOpen]);

  // Select address

  const handleSelectAddress = (id: number | "new") => {
    setSelectedAddressId(id);

    if (id === "new") {
      setFullName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setLandmark("");
      setCity("");
      setState("");
      setPincode("");
      return;
    }

    const selected = savedAddresses.find((a) => a.id === id);

    if (selected) {
      applySavedAddress(selected);
    }
  };

  // Cart items

  const cartItems: CheckoutDisplayItem[] = useMemo(() => {
    if (!apiCart?.items?.length) return [];

    return apiCart.items.map((item) => ({
      id: item.cartItemId,
      productId: item.prasadId,
      name: item.prasadName,
      image: item.imageUrl || "/images/fallback.png",
      weight: `${item.weight} ${item.unit}`,
      price: item.price,
      quantity: item.quantity,
    }));
  }, [apiCart]);

  // Calculations

  const totalItems = useMemo(
    () => cartItems.reduce((total, item) => total + item.quantity, 0),
    [cartItems],
  );

  const subtotal = useMemo(
    () =>
      cartItems.reduce((total, item) => total + item.price * item.quantity, 0),
    [cartItems],
  );

  const deliveryCharge = subtotal > 0 ? 50 : 0;
  const totalAmount = subtotal + deliveryCharge;

  // Quantity update

  const handleQuantityChange = useCallback(
    async (item: CheckoutDisplayItem, delta: number) => {
      const nextQuantity = item.quantity + delta;

      if (nextQuantity < 1 || !updateQuantity) return;

      try {
        await updateQuantity(item.id, nextQuantity);
      } catch (error) {
        console.error("Quantity update failed:", error);
        alert("Unable to update quantity. Please try again.");
      }
    },
    [updateQuantity],
  );

  // Place order

  const handlePlaceOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isSubmitting) return;

    if (!cartItems.length) {
      router.push("/prasadam");
      return;
    }

    if (
      !fullName.trim() ||
      !phone.trim() ||
      !address.trim() ||
      !city.trim() ||
      !state.trim() ||
      !pincode.trim()
    ) {
      setIsOrderModalOpen(false);
      alert("Please fill all required delivery details.");
      return;
    }

    if (phone.length !== 10) {
      setIsOrderModalOpen(false);
      alert("Please enter a valid 10 digit mobile number.");
      return;
    }

    if (pincode.length !== 6) {
      setIsOrderModalOpen(false);
      alert("Please enter a valid 6 digit PIN code.");
      return;
    }

    setIsSubmitting(true);

    try {
      let resolvedAddressId: number | null =
        typeof selectedAddressId === "number" ? selectedAddressId : null;

      // Create new address

      if (selectedAddressId === "new") {
        try {
          const response = await createAddress({
            recipientName: fullName.trim(),
            phoneNumber: phone.trim(),
            email: email.trim() || undefined,
            fullAddress: address.trim(),
            landmark: landmark.trim() || undefined,
            city: city.trim(),
            state: state.trim(),
            pincode: pincode.trim(),
            isDefault: saveThisAddress && savedAddresses.length === 0,
          });

          if (response?.data?.id) {
            resolvedAddressId = response.data.id;
          }
        } catch (error) {
          console.error("Address creation failed:", error);
          alert("Failed to save delivery address. Please try again.");
          return;
        }
      }

      // Update existing address when edited
      else if (typeof selectedAddressId === "number") {
        const original = savedAddresses.find((a) => a.id === selectedAddressId);

        const changed =
          original &&
          (original.recipientName !== fullName.trim() ||
            original.phoneNumber !== phone.trim() ||
            (original.email || "") !== email.trim() ||
            original.fullAddress !== address.trim() ||
            (original.landmark || "") !== landmark.trim() ||
            original.city !== city.trim() ||
            original.state !== state.trim() ||
            original.pincode !== pincode.trim());

        if (changed && original) {
          try {
            await updateAddress(selectedAddressId, {
              recipientName: fullName.trim(),
              phoneNumber: phone.trim(),
              email: email.trim() || undefined,
              fullAddress: address.trim(),
              landmark: landmark.trim() || undefined,
              city: city.trim(),
              state: state.trim(),
              pincode: pincode.trim(),
              isDefault: original.isDefault,
            });
          } catch (error) {
            console.error("Address update failed:", error);
            alert("Failed to update saved address.");
            return;
          }
        }
      }

      if (!resolvedAddressId) {
        alert("Please select or enter a valid delivery address.");
        return;
      }

      // Create server order

      const cartItemIds = apiCart?.items?.length
        ? apiCart.items.map((item) => item.cartItemId)
        : null;

      let serverOrder: ServerOrderResponse;

      // Call Prasad Order Create API
      try {
        const returnUrl = `${window.location.origin}/prasadam/payment-status`;
        const rawOrder = await createOrder({
          cartItemIds,
          deliveryAddressId: resolvedAddressId,
          customerComment: customerComment.trim() || undefined,
          returnUrl,
          paymentGateway: "CASHFREE",
        });
        serverOrder = validateCreatePrasadOrderResult(rawOrder);
      } catch (orderErr: unknown) {
        const message =
          orderErr instanceof Error
            ? orderErr.message
            : "Failed to place order. Please try again.";
        alert(message);
        setIsSubmitting(false);
        return;
      }

      safeSessionStorageSet(
        "pendingPrasadOrderId",
        String(serverOrder.orderId),
      );
      safeSessionStorageSet(
        "pendingPrasadOrderNumber",
        String(serverOrder.orderNumber),
      );

      try {
        await openCashfreeSandboxCheckout(
          serverOrder.paymentSessionId as string,
        );
      } catch (checkoutErr: unknown) {
        const message =
          checkoutErr instanceof Error
            ? checkoutErr.message
            : "Unable to open Cashfree Sandbox checkout. Please try again.";
        alert(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Loading screen

  if (apiCartLoading) {
    return (
      <main className={`${SHELL} px-4 py-8`}>
        <div className="mx-auto max-w-[1320px] animate-pulse space-y-6">
          <div className="h-24 rounded-3xl bg-[#eee3d2]" />

          <div className="grid gap-6 lg:grid-cols-[1fr_390px]">
            <div className="h-[550px] rounded-3xl bg-[#eee3d2]" />
            <div className="h-[400px] rounded-3xl bg-[#eee3d2]" />
          </div>
        </div>
      </main>
    );
  }

  // Empty cart

  if (!cartItems.length) {
    return (
      <main
        className={`${SHELL} flex min-h-[80dvh] items-center justify-center px-4`}
      >
        <div className={`${CARD} max-w-[420px] text-center`}>
          <div className="mx-auto grid h-24 w-24 place-items-center rounded-3xl bg-[#fff0df] text-[#a71919]">
            <ShoppingBag size={42} />
          </div>

          <h2 className="mt-6 text-2xl font-extrabold text-[#561010]">
            Your Cart is Empty
          </h2>

          <p className="mt-2 text-sm leading-6 text-[#89796d]">
            Add your favourite sacred prasadam items before continuing to
            checkout.
          </p>

          <button
            type="button"
            onClick={() => router.push("/prasadam")}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#a71919] font-bold text-white transition hover:bg-[#821010]"
          >
            Explore Prasadam
            <ArrowRight size={17} />
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className={`${SHELL} pb-48 lg:pb-12`}>
      <form
        id="checkout-form"
        onSubmit={handlePlaceOrder}
        className="mx-auto max-w-[1380px] px-3.5 py-6 sm:px-6 lg:px-8 lg:py-9"
      >
        {/* HEADER */}

        <header className="mb-7 flex flex-col justify-between gap-5 rounded-3xl border border-[#eadfce] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-7">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#fff1df] px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#a76a1c]">
              <Sparkles size={14} />
              Sacred Checkout
            </div>

            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#561010] sm:text-3xl">
              Complete Your Prasadam Order
            </h1>

            <p className="mt-1 text-xs text-[#89796d] sm:text-sm">
              A little devotion, delivered to your doorstep.
            </p>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold">
            <StepPill index="01" label="Address" active />
            <span className="text-[#d8c7ae]">—</span>
            <StepPill index="02" label="Payment" active />
            <span className="text-[#d8c7ae]">—</span>
            <StepPill index="03" label="Confirm" />
          </div>
        </header>

        {/* MAIN GRID */}

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_390px] lg:gap-8">
          {/* LEFT COLUMN */}

          <div className="space-y-6">
            {/* DELIVERY ADDRESS */}

            <section className={CARD}>
              <SectionHeading
                icon={<MapPin size={20} />}
                step="01"
                title="Delivery Details"
                subtitle="Where should we deliver your sacred prasadam?"
              />

              {/* Saved addresses */}

              {savedAddresses?.length > 0 && (
                <div className="mt-7">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#79695c]">
                      Saved Addresses
                    </p>

                    <button
                      type="button"
                      onClick={() => handleSelectAddress("new")}
                      className="flex items-center gap-1.5 rounded-lg bg-[#fff1ed] px-3 py-2 text-xs font-bold text-[#a71919] transition hover:bg-[#ffe5df]"
                    >
                      <Plus size={14} />
                      Add New
                    </button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {savedAddresses.map((addr) => {
                      const selected = selectedAddressId === addr.id;

                      return (
                        <button
                          type="button"
                          key={addr.id}
                          onClick={() => handleSelectAddress(addr.id)}
                          aria-pressed={selected}
                          className={`rounded-2xl border p-4 text-left transition-all ${
                            selected
                              ? "border-[#a71919] bg-[#fff8f3] ring-2 ring-[#a71919]/10"
                              : "border-[#eadfce] bg-[#fffdfa] hover:border-[#c69c65]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-[#3e3026]">
                                {addr.recipientName}
                              </span>

                              {addr.isDefault && (
                                <span className="rounded-full bg-[#fff0dc] px-2 py-0.5 text-[9px] font-bold text-[#a66a1a]">
                                  DEFAULT
                                </span>
                              )}
                            </div>

                            <CheckCircle2
                              size={19}
                              className={
                                selected ? "text-[#a71919]" : "text-[#d7cbb9]"
                              }
                            />
                          </div>

                          <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#817368]">
                            {addr.fullAddress}
                            {addr.landmark ? `, ${addr.landmark}` : ""}
                          </p>

                          <p className="mt-2 text-xs font-semibold text-[#59483a]">
                            {addr.city}, {addr.state} - {addr.pincode}
                          </p>

                          <p className="mt-2 text-[11px] text-[#958679]">
                            +91 {addr.phoneNumber}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Address form */}

              <div className="mt-7 grid gap-4 sm:grid-cols-2">
                <InputField
                  label="Full Name"
                  placeholder="Enter recipient name"
                  value={fullName}
                  onChange={setFullName}
                  required
                />

                <InputField
                  label="Mobile Number"
                  placeholder="10-digit mobile number"
                  value={phone}
                  onChange={(value) => setPhone(normalizePhone(value))}
                  inputMode="numeric"
                  required
                />

                <InputField
                  label="Email Address"
                  placeholder="Enter email address"
                  value={email}
                  onChange={setEmail}
                  type="email"
                />

                <InputField
                  label="PIN Code"
                  placeholder="6-digit PIN code"
                  value={pincode}
                  onChange={(value) =>
                    setPincode(value.replace(/\D/g, "").slice(0, 6))
                  }
                  inputMode="numeric"
                  required
                />

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs font-bold text-[#514237]">
                    Full Address *
                  </label>

                  <textarea
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    required
                    rows={3}
                    placeholder="House / Flat / Building / Street"
                    className="w-full resize-none rounded-xl border border-[#e8ddce] bg-[#fffdfa] px-4 py-3 text-sm text-[#392c24] outline-none transition focus:border-[#a71919] focus:ring-4 focus:ring-[#a71919]/10"
                  />
                </div>

                <InputField
                  label="Landmark"
                  placeholder="Nearby temple or landmark"
                  value={landmark}
                  onChange={setLandmark}
                />

                <InputField
                  label="City"
                  placeholder="Enter city"
                  value={city}
                  onChange={setCity}
                  required
                />

                <div className="sm:col-span-2">
                  <InputField
                    label="State"
                    placeholder="Enter state"
                    value={state}
                    onChange={setState}
                    required
                  />
                </div>

                {selectedAddressId === "new" && (
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-[#fffaf2] p-3 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={saveThisAddress}
                      onChange={(e) => setSaveThisAddress(e.target.checked)}
                      className="h-4 w-4 accent-[#a71919]"
                    />

                    <span className="text-xs font-semibold text-[#645448]">
                      Save this address for future deliveries
                    </span>
                  </label>
                )}
              </div>
            </section>

            {/* PAYMENT */}

            <section className={CARD}>
              <SectionHeading
                icon={<CreditCard size={20} />}
                step="02"
                title="Payment Method"
                subtitle="Select your preferred payment option."
              />

              <div className="mt-7 grid gap-3 sm:grid-cols-3">
                <PaymentOption
                  active={paymentMethod === "upi"}
                  icon={<Wallet size={23} />}
                  title="UPI"
                  subtitle="GPay, PhonePe, Paytm"
                  onClick={() => setPaymentMethod("upi")}
                />

                <PaymentOption
                  active={paymentMethod === "card"}
                  icon={<CreditCard size={23} />}
                  title="Card"
                  subtitle="Debit / Credit Card"
                  onClick={() => setPaymentMethod("card")}
                />

                <PaymentOption
                  active={paymentMethod === "cod"}
                  icon={<Package size={23} />}
                  title="Cash on Delivery"
                  subtitle="Pay on delivery"
                  onClick={() => setPaymentMethod("cod")}
                />
              </div>

              <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#eee0ca] bg-[#fffaf1] p-4">
                <Lock size={18} className="mt-0.5 shrink-0 text-[#b77a27]" />

                <div>
                  <p className="text-xs font-bold text-[#574535]">
                    Secure Checkout
                  </p>

                  <p className="mt-1 text-[11px] leading-5 text-[#8b7b6d]">
                    Your payment details are handled through the secure payment
                    gateway.
                  </p>
                </div>
              </div>

              {/* Delivery instructions */}

              <div className="mt-6 border-t border-[#f0e7da] pt-5">
                <label className="mb-2 block text-xs font-bold text-[#514237]">
                  Delivery Instructions
                  <span className="ml-1 font-normal text-[#a99a8c]">
                    (Optional)
                  </span>
                </label>

                <textarea
                  value={customerComment}
                  onChange={(e) => setCustomerComment(e.target.value)}
                  rows={3}
                  placeholder="e.g. Ring the bell, call before delivery..."
                  className="w-full resize-none rounded-xl border border-[#e8ddce] bg-[#fffdfa] px-4 py-3 text-sm outline-none transition focus:border-[#a71919] focus:ring-4 focus:ring-[#a71919]/10"
                />
              </div>
            </section>
          </div>

          {/* RIGHT ORDER SUMMARY */}

          <aside className="fixed bottom-[calc(70px+env(safe-area-inset-bottom))] left-0 right-0 z-40 border-t border-[#e9ddcd] bg-white/95 shadow-[0_-8px_30px_rgba(50,30,10,0.1)] backdrop-blur-xl lg:sticky lg:top-8 lg:z-auto lg:flex lg:max-h-[calc(100dvh-64px)] lg:flex-col lg:overflow-hidden lg:rounded-3xl lg:border lg:bg-white lg:shadow-[0_12px_40px_rgba(74,42,15,0.06)]">
            {/* Mobile order strip */}

            <button
              type="button"
              onClick={() => setIsOrderModalOpen(true)}
              className="flex w-full items-center justify-between border-b border-[#f0e7da] bg-[#f2eeff] px-5 py-3 text-xs font-bold text-[#561010] lg:hidden"
            >
              <span className="flex items-center gap-2">
                <ShoppingBag size={15} />
                View Order ({totalItems} items)
              </span>

              <span className="flex items-center gap-1 text-[#a71919]">
                Details
                <ChevronUp size={16} />
              </span>
            </button>

            <div className="mx-auto flex w-full max-w-[760px] items-center justify-between gap-4 px-4 py-3 lg:flex-1 lg:max-w-none lg:flex-col lg:items-stretch lg:justify-start lg:overflow-hidden lg:p-6">
              {/* Desktop title */}

              <div className="hidden items-center justify-between lg:flex">
                <div>
                  <h2 className="text-lg font-extrabold text-[#561010]">
                    Order Summary
                  </h2>

                  <p className="mt-1 text-[11px] text-[#978779]">
                    Review your selected prasadam
                  </p>
                </div>

                <span className="rounded-full bg-[#fff1e0] px-3 py-1 text-xs font-bold text-[#a66b1d]">
                  {totalItems} Items
                </span>
              </div>

              {/* Desktop products */}

              <div className="hidden min-h-0 flex-1 overflow-y-auto border-y border-[#eee5d9] py-4 lg:block">
                <OrderItemsList
                  items={cartItems}
                  layout="list"
                  showBadge
                  onQuantityChange={handleQuantityChange}
                />
              </div>

              {/* Desktop price details */}

              <div className="hidden space-y-3 border-b border-[#eee5d9] py-5 lg:block">
                <PriceRow
                  label="Subtotal"
                  value={`₹${formatPrice(subtotal)}`}
                />

                <PriceRow
                  label="Delivery Charges"
                  value={`₹${formatPrice(deliveryCharge)}`}
                />

                <PriceRow label="Items" value={`${totalItems}`} />
              </div>

              {/* Total */}

              <div className="min-w-0 flex-1 lg:flex-none lg:py-5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#958779] lg:text-xs lg:normal-case lg:tracking-normal">
                  Total Amount
                </p>

                <strong className="mt-1 block text-xl font-extrabold text-[#a71919] lg:text-3xl">
                  ₹{formatPrice(totalAmount)}
                </strong>

                <p className="mt-1 text-[10px] text-[#98897b]">
                  Inclusive of ₹{formatPrice(deliveryCharge)} delivery
                </p>
              </div>

              {/* Place order */}

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#a71919] to-[#7c1010] px-5 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(167,25,25,0.2)] transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 lg:h-14 lg:w-full"
              >
                {isSubmitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Placing...
                  </>
                ) : (
                  <>
                    <span className="lg:hidden">Place Order</span>
                    <span className="hidden lg:inline">
                      Place Order • ₹{formatPrice(totalAmount)}
                    </span>
                    <ArrowRight size={17} />
                  </>
                )}
              </button>

              <div className="hidden items-center justify-center gap-2 text-[10px] font-semibold text-[#817367] lg:flex">
                <ShieldCheck size={16} className="text-green-600" />
                Trusted Temple Dispatch
              </div>
            </div>
          </aside>
        </div>
      </form>

      {/* MOBILE ORDER BOTTOM SHEET */}

      {isOrderModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-modal-title"
        >
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close order details"
            onClick={() => setIsOrderModalOpen(false)}
            className="animate-backdrop-in absolute inset-0 bg-[#24130d]/55 backdrop-blur-sm"
          />

          {/* Sheet */}
          <div className="animate-sheet-up relative z-10 flex max-h-[75dvh] min-h-[45dvh] w-full flex-col rounded-t-[30px] border-t border-[#eadfce] bg-white shadow-2xl will-change-transform">
            <div className="flex justify-center pt-3">
              <span className="h-1 w-12 rounded-full bg-[#ded2c2]" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#eee5d9] px-5 py-4">
              <div>
                <h2
                  id="order-modal-title"
                  className="text-lg font-extrabold text-[#561010]"
                >
                  Your Order
                </h2>

                <p className="mt-1 text-xs text-[#978779]">
                  {totalItems} products selected
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsOrderModalOpen(false)}
                aria-label="Close"
                className="grid h-9 w-9 place-items-center rounded-full bg-[#f7efe5] text-[#561010]"
              >
                <X size={18} />
              </button>
            </div>

            {/* Products */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <OrderItemsList
                items={cartItems}
                layout="grid"
                onQuantityChange={handleQuantityChange}
              />
            </div>

            {/* Footer */}
            <div className="space-y-1.5 border-t border-[#eee5d9] bg-[#fffaf3] px-4 py-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]">
              <PriceRow label="Subtotal" value={`₹${formatPrice(subtotal)}`} />

              <PriceRow
                label="Delivery Charges"
                value={`₹${formatPrice(deliveryCharge)}`}
              />

              <div className="flex items-center justify-between border-t border-[#eadfce] pt-1.5">
                <span className="text-xs font-extrabold text-[#561010]">
                  Total Amount
                </span>

                <strong className="text-base font-extrabold text-[#a71919]">
                  ₹{formatPrice(totalAmount)}
                </strong>
              </div>

              <button
                type="submit"
                form="checkout-form"
                disabled={isSubmitting}
                className="mt-1 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#a71919] text-xs font-extrabold text-white disabled:opacity-60"
              >
                {isSubmitting
                  ? "Placing Order..."
                  : `Place Order • ₹${formatPrice(totalAmount)}`}
                {!isSubmitting && <ArrowRight size={15} />}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// --------------------------------------------------
// STEP PILL
// --------------------------------------------------

function StepPill({
  index,
  label,
  active = false,
}: {
  index: string;
  label: string;
  active?: boolean;
}) {
  return (
    <span
      className={`flex items-center gap-1.5 rounded-full px-3 py-2 ${
        active ? "bg-[#561010] text-white" : "bg-[#f5eee4] text-[#958779]"
      }`}
    >
      <span className="text-[10px]">{index}</span>
      <span>{label}</span>
    </span>
  );
}

// --------------------------------------------------
// SECTION HEADING
// --------------------------------------------------

function SectionHeading({
  icon,
  step,
  title,
  subtitle,
}: {
  icon: ReactNode;
  step: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-start gap-4">
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#a71919] to-[#751010] text-white shadow-lg shadow-[#a71919]/15">
        {icon}
      </div>

      <div className="min-w-0">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#b77b29]">
          STEP {step}
        </p>

        <h2 className="mt-1 text-lg font-extrabold text-[#561010] sm:text-xl">
          {title}
        </h2>

        <p className="mt-1 text-xs leading-5 text-[#938477]">{subtitle}</p>
      </div>
    </div>
  );
}

// --------------------------------------------------
// INPUT FIELD
// --------------------------------------------------

type InputFieldProps = {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
  inputMode?: "text" | "numeric" | "email" | "tel";
};

function InputField({
  label,
  placeholder,
  value,
  onChange,
  required = false,
  type = "text",
  inputMode = "text",
}: InputFieldProps) {
  return (
    <div>
      <label className="mb-2 block text-xs font-bold text-[#514237]">
        {label}
        {required && <span className="ml-1 text-[#a71919]">*</span>}
      </label>

      <input
        type={type}
        inputMode={inputMode}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={INPUT}
      />
    </div>
  );
}

// --------------------------------------------------
// PAYMENT OPTION
// --------------------------------------------------

function PaymentOption({
  active,
  icon,
  title,
  subtitle,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative flex min-h-[105px] items-center gap-3 rounded-2xl border p-4 text-left transition-all sm:flex-col sm:items-start ${
        active
          ? "border-[#a71919] bg-[#fff7f2] ring-2 ring-[#a71919]/10"
          : "border-[#eadfce] bg-[#fffdfa] hover:border-[#c7a06f]"
      }`}
    >
      <div
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
          active ? "bg-[#a71919] text-white" : "bg-[#fff0df] text-[#a71919]"
        }`}
      >
        {icon}
      </div>

      <div>
        <p className="text-sm font-extrabold text-[#46352a]">{title}</p>

        <p className="mt-1 text-[10px] text-[#948477]">{subtitle}</p>
      </div>

      {active && (
        <span className="absolute right-3 top-3 grid h-5 w-5 place-items-center rounded-full bg-[#a71919] text-xs font-bold text-white">
          ✓
        </span>
      )}
    </button>
  );
}

// --------------------------------------------------
// PRODUCT IMAGE WITH FALLBACK
// --------------------------------------------------

function ProductImage({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [imageSrc, setImageSrc] = useState(src);

  useEffect(() => {
    setImageSrc(src);
  }, [src]);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-2xl border border-[#eee3d5] bg-[#fffaf2] ${className}`}
    >
      <img
        src={imageSrc || "/images/fallback.png"}
        alt={alt}
        loading="lazy"
        onError={() => {
          if (imageSrc !== "/images/fallback.png") {
            setImageSrc("/images/fallback.png");
          }
        }}
        className="absolute inset-0 block !h-full !w-full object-cover object-center transition-transform duration-300  motion-reduce:transform-none"
      />
    </div>
  );
}

// --------------------------------------------------
// ORDER ITEMS LIST
// --------------------------------------------------

function OrderItemsList({
  items,
  showBadge = false,
  layout = "list",
  onQuantityChange,
}: {
  items: CheckoutDisplayItem[];
  showBadge?: boolean;
  layout?: "list" | "grid";
  onQuantityChange?: (item: CheckoutDisplayItem, delta: number) => void;
}) {
  if (layout === "grid") {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-[#eadfce] bg-white p-3.5 transition hover:border-[#d5b78c]"
          >
            <div className="flex items-center gap-3">
              <ProductImage
                src={item.image}
                alt={item.name}
                className="h-16 w-16"
              />

              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 text-xs font-extrabold leading-5 text-[#561010]">
                  {item.name}
                </h3>

                <p className="mt-1 text-[10px] text-[#8c7d70]">{item.weight}</p>

                <p className="mt-1 text-xs font-bold text-[#a71919]">
                  ₹{formatPrice(item.price)}
                </p>
              </div>
              <QuantityControl
                item={item}
                onQuantityChange={onQuantityChange}
              />

              <strong className="text-sm font-extrabold text-[#561010]">
                ₹{formatPrice(item.price * item.quantity)}
              </strong>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="divide-y divide-[#f0e7da]">
      {items.map((item) => (
        <div
          key={item.id}
          className="flex items-center gap-3 py-4 first:pt-0 last:pb-0"
        >
          <div className="relative">
            <ProductImage
              src={item.image}
              alt={item.name}
              className="h-[68px] w-[68px]"
            />

            {showBadge && (
              <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-[#a71919] px-1 text-[10px] font-extrabold text-white">
                {item.quantity}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-xs font-extrabold leading-5 text-[#561010]">
              {item.name}
            </h3>

            <p className="mt-1 text-[10px] text-[#8c7d70]">
              {item.weight} · ₹{formatPrice(item.price)}
            </p>

            <QuantityControl item={item} onQuantityChange={onQuantityChange} />
          </div>

          <strong className="shrink-0 text-xs font-extrabold text-[#561010]">
            ₹{formatPrice(item.price * item.quantity)}
          </strong>
        </div>
      ))}
    </div>
  );
}

// --------------------------------------------------
// QUANTITY CONTROL
// --------------------------------------------------

function QuantityControl({
  item,
  onQuantityChange,
}: {
  item: CheckoutDisplayItem;
  onQuantityChange?: (item: CheckoutDisplayItem, delta: number) => void;
}) {
  return (
    <div className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[#e9ddce] bg-[#fffaf3] p-1">
      <button
        type="button"
        disabled={!onQuantityChange || item.quantity <= 1}
        onClick={() => onQuantityChange?.(item, -1)}
        aria-label={`Decrease quantity of ${item.name}`}
        className="grid h-6 w-6 place-items-center rounded-md text-[#a71919] transition hover:bg-[#f2e5d6] disabled:opacity-30"
      >
        <Minus size={13} />
      </button>

      <span className="min-w-4 text-center text-xs font-extrabold text-[#4a382b]">
        {item.quantity}
      </span>

      <button
        type="button"
        disabled={!onQuantityChange}
        onClick={() => onQuantityChange?.(item, 1)}
        aria-label={`Increase quantity of ${item.name}`}
        className="grid h-6 w-6 place-items-center rounded-md text-[#a71919] transition hover:bg-[#f2e5d6] disabled:opacity-30"
      >
        <Plus size={13} />
      </button>
    </div>
  );
}

// --------------------------------------------------
// PRICE ROW
// --------------------------------------------------

function PriceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-xs">
      <span className="text-[#87776a]">{label}</span>

      <strong className="font-extrabold tabular-nums text-[#443328]">
        {value}
      </strong>
    </div>
  );
}
