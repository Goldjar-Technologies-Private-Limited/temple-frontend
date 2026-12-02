export type DonationStatus = "successful" | "pending" | "failed";

export type DonationItem = {
  id: string;
  transactionId: string;
  title: string;
  date: string;
  amount: number;
  paymentMethod: string;
  status: DonationStatus;
  donorName: string;
};

export type DonationFilterType = "all" | DonationStatus;

export const DONATION_FILTERS: { key: DonationFilterType; label: string }[] = [
  { key: "all", label: "All" },
  { key: "successful", label: "Successful" },
  { key: "pending", label: "Pending" },
  { key: "failed", label: "Failed" },
];

export const DONATION_FREQUENCIES = [
  { id: "daily", title: "Daily", subtitle: "Every day" },
  { id: "weekly", title: "Weekly", subtitle: "Every week" },
  { id: "monthly", title: "Monthly", subtitle: "Every month" },
];

export const DONATION_AMOUNTS = ["101", "501", "1001", "5001"];
