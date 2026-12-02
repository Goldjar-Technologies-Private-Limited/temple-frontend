import { jsPDF } from "jspdf";

const formatPrice = (amount: number) =>
  Number(amount || 0).toLocaleString("en-IN");

export const generateDonationReceipt = (donation: {
  id?: number | string;
  donationNumber?: string;
  paymentTransactionId?: string;
  transactionId?: string;
  donorName?: string;
  donorPhone?: string;
  panNumber?: string | null;
  sevaName?: string;
  title?: string;
  sevaCategory?: string;
  paymentGateway?: string | null;
  paymentMethod?: string;
  createdAt?: string;
  date?: string;
  paymentStatus?: string;
  status?: string;
  amount?: number;
}) => {
  const pdf = new jsPDF();

  const pageWidth = pdf.internal.pageSize.getWidth();
  const centerX = pageWidth / 2;

  // Header background
  pdf.setFillColor(100, 16, 16);
  pdf.rect(0, 0, pageWidth, 48, "F");

  // Temple name
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(19);

  pdf.text("SHRI GOVARDHANNATH", centerX, 19, {
    align: "center",
  });

  pdf.setFontSize(11);

  pdf.text("TEMPLE DONATION RECEIPT", centerX, 30, {
    align: "center",
  });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);

  pdf.text("Thank you for your generous seva", centerX, 39, {
    align: "center",
  });

  // Receipt heading
  pdf.setTextColor(100, 16, 16);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);

  pdf.text("DONATION RECEIPT", centerX, 65, {
    align: "center",
  });

  // Divider
  pdf.setDrawColor(220, 200, 170);
  pdf.line(20, 78, pageWidth - 20, 78);

  const formattedDate = donation.createdAt
    ? new Date(donation.createdAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : donation.date || new Date().toLocaleDateString("en-IN");

  // Receipt details
  const details: [string, string][] = [
    ["Receipt / Donation No", String(donation.donationNumber || donation.id || "N/A")],
    ["Transaction ID", String(donation.paymentTransactionId || "N/A")],
    ["Donor Name", String(donation.donorName || "N/A")],
    ...(donation.panNumber ? [["PAN Number", String(donation.panNumber)] as [string, string]] : []),
    ...(donation.donorPhone ? [["Phone Number", String(donation.donorPhone)] as [string, string]] : []),
    ["Seva Name", String(donation.sevaName || donation.title || "Temple Donation")],
    ...(donation.sevaCategory ? [["Seva Category", String(donation.sevaCategory)] as [string, string]] : []),
    ["Payment Gateway", String(donation.paymentGateway || donation.paymentMethod || "MOCK / Online")],
    ["Donation Date", formattedDate],
    ["Payment Status", String(donation.paymentStatus || "SUCCESS")],
  ];

  let y = 95;

  details.forEach(([label, value]) => {
    pdf.setTextColor(130, 115, 100);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);

    pdf.text(label, 22, y);

    pdf.setTextColor(65, 45, 35);
    pdf.setFont("helvetica", "bold");

    const wrappedValue = pdf.splitTextToSize(value, 85);

    pdf.text(wrappedValue, pageWidth - 22, y, {
      align: "right",
    });

    y += Math.max(10, wrappedValue.length * 4.8);
  });

  // Amount section
  y += 5;

  pdf.setFillColor(255, 247, 232);
  pdf.roundedRect(20, y, pageWidth - 40, 29, 3, 3, "F");

  pdf.setTextColor(100, 16, 16);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);

  pdf.text("TOTAL OFFERING", 27, y + 18);

  pdf.setFontSize(17);

  pdf.text(
    `INR ${formatPrice(Number(donation.amount || 0))}`,
    pageWidth - 27,
    y + 18,
    { align: "right" },
  );

  // Footer
  y += 48;

  pdf.setDrawColor(220, 200, 170);
  pdf.line(20, y, pageWidth - 20, y);

  pdf.setTextColor(100, 16, 16);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);

  pdf.text(
    "Jai Shree Krishna!",
    centerX,
    y + 12,
    { align: "center" },
  );

  pdf.setTextColor(130, 115, 100);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);

  pdf.text(
    "Every act of seva begins with a generous heart.",
    centerX,
    y + 20,
    { align: "center" },
  );

  pdf.setFontSize(8);

  pdf.text(
    "Shri Govardhannath Haveli • Sacred Offerings & Seva",
    centerX,
    y + 29,
    { align: "center" },
  );

  // Download PDF
  const safeId = String(donation.donationNumber || donation.id || "receipt").replace(
    /[^a-zA-Z0-9-_]/g,
    "-",
  );

  pdf.save(`Temple-Receipt-${safeId}.pdf`);
};
