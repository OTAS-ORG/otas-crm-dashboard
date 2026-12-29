import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { invoiceService } from "../services/api";
import { clientService } from "../services/api";
import type { Invoice, Client, InvoiceItem, DiscountType } from "../types";
import { downloadAsImage, downloadAsPDF } from "../utils/export";
import {
  calculateItemPricing,
  calculateInvoiceTotals,
  formatDiscountLabel,
  formatMoney,
  getItemOriginalAmount,
  hardwareAmount,
  hardwareError,
  hydrateInvoiceItem,
  type InvoiceCurrency,
} from "../utils/invoicePricing";
import {
  ArrowLeft,
  FileText,
  Image as ImageIcon,
  CheckCircle,
  CreditCard,
  Save,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
  Tag,
  Gift,
} from "lucide-react";
import { HardwareFields, HardwareNotes, HardwareTotals } from "../components/HardwareFields";
import InvoiceTypePicker from "../components/InvoiceTypePicker";
import type { InvoiceType, ServiceFeeType } from "../types";

const PaidSeal: React.FC = () => (
  <img
    src="/seal.png"
    alt="PAID Seal"
    style={{
      width: "130px",
      height: "130px",
      objectFit: "contain",
      pointerEvents: "none",
      userSelect: "none",
      flexShrink: 0,
    }}
  />
);

const createEmptyItem = (type: InvoiceType | null): InvoiceItem => {
  const base = { description: "", originalAmount: 0, amount: 0, discountType: "none" as const };
  if (type === "hardware_sale") return { ...base, quantity: 1, unitType: "Pcs" };
  if (type === "service_fee") return { ...base, startDate: "", endDate: "" };
  return { ...base, paymentTerm: "" };
};

const buildEditDataFromInvoice = (invData: Invoice) => {
  const currency: InvoiceCurrency = invData.currency === "USD" ? "USD" : "MMK";
  const clientVal: unknown = invData.clientId;
  const normalizedClientId =
    typeof clientVal === "string"
      ? clientVal
      : clientVal && typeof clientVal === "object" && "_id" in clientVal
        ? String((clientVal as { _id: string })._id)
        : "";

  const hydratedItems = invData.items?.length
    ? invData.items.map((item) => hydrateInvoiceItem(item, currency))
    : [createEmptyItem(invData.type || "customize_project")];

  return {
    clientId: normalizedClientId,
    companyName: invData.companyName || "",
    contactPerson: invData.contactPerson || "",
    contactInfo: invData.contactInfo || "",
    projectId: invData.projectId || "",
    items: hydratedItems,
    amount: invData.amount || 0,
    discountType: (invData.discountType || "none") as DiscountType,
    discountValue: invData.discountValue || 0,
    discountReason: invData.discountReason || "",
    currency,
    exchangeRate: invData.exchangeRate || 0,
    platformFeeRate: invData.platformFeeRate || 0,
    additionalCharges: invData.additionalCharges || [],
    date: invData.date
      ? invData.date.split("T")[0]
      : new Date().toISOString().split("T")[0],
    dueDate: invData.dueDate ? invData.dueDate.split("T")[0] : "",
    serviceStartDate: invData.serviceStartDate
      ? invData.serviceStartDate.split("T")[0]
      : "",
    serviceEndDate: invData.serviceEndDate
      ? invData.serviceEndDate.split("T")[0]
      : "",
    paymentMethod: invData.paymentMethod || "KBZPay (Kpay)",
  };
};

const InvoiceDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isNew = id === "new";

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<"invoice" | "customer">("invoice");
  const [showPreview, setShowPreview] = useState(false);
  const [isEditing, setIsEditing] = useState(isNew);
  const [updateSuccess, setUpdateSuccess] = useState(false);
  const [invoiceType, setInvoiceType] = useState<InvoiceType | null>(
    isNew ? null : "customize_project",
  );
  const isHardware = invoiceType === "hardware_sale";
  const [saveError, setSaveError] = useState("");
  const [serviceType, setServiceType] = useState<ServiceFeeType>("server");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("KBZPay (Kpay)");
  const [additionalNote, setAdditionalNote] = useState("");
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [senderName, setSenderName] = useState("");
  const [paymentDate, setPaymentDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Edit form data
  const [editData, setEditData] = useState<any>({
    clientId: "",
    companyName: "",
    contactPerson: "",
    contactInfo: "",
    projectId: "",
    items: [createEmptyItem("customize_project")],
    amount: 0,
    discountType: "none" as DiscountType,
    discountValue: 0,
    discountReason: "",
    currency: "MMK",
    exchangeRate: 0,
    platformFeeRate: 0,
    additionalCharges: [] as { name: string; amount: number }[],
    date: new Date().toISOString().split("T")[0],
    dueDate: "",
    serviceStartDate: "",
    serviceEndDate: "",
    paymentMethod: "KBZPay (Kpay)",
  });

  useEffect(() => {
    const init = async () => {
      try {
        const clientData = await clientService.getClients();
        setClients(clientData);

        if (!isNew && id) {
          const invData = await invoiceService.getInvoice(id);
          setInvoice(invData);
          setInvoiceType(invData.type || "customize_project");
          setServiceType(invData.serviceType || "server");
          setEditData(buildEditDataFromInvoice(invData));
        }
      } catch (error) {
        console.error("Error initializing:", error);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id, isNew]);

  const handleClientSelect = (clientId: string) => {
    const client = clients.find((c) => c._id === clientId);
    if (client) {
      setEditData({
        ...editData,
        clientId: client._id,
        companyName: client.companyName,
        contactPerson: client.contactPerson,
        contactInfo: client.contactInfo,
        projectId: client.projectId || "",
      });
    }
  };

  const recalcItemsWithCurrency = (
    items: InvoiceItem[],
    currency: InvoiceCurrency = editData.currency === "USD" ? "USD" : "MMK",
  ) => {
    const recalculated = items.map(item => calculateItemPricing(
      isHardware ? { ...item, originalAmount: hardwareAmount(item, currency), amount: 0 } : item,
      currency,
    ));
    const totalAmount = recalculated.reduce((sum, item) => sum + (item.amount || 0), 0);
    return { recalculated, totalAmount };
  };

  const handleItemChange = (
    index: number,
    field: keyof InvoiceItem,
    value: any,
  ) => {
    const newItems = [...editData.items];
    const updatedItem: InvoiceItem = { ...newItems[index], [field]: value };
    if (field === "isFoc" && value === true) {
      updatedItem.discountType = "none";
      updatedItem.discountValue = 0;
      updatedItem.discountAmount = 0;
      updatedItem.discountReason = "";
    }
    if (field === "discountType" && value === "none") {
      updatedItem.discountValue = 0;
      updatedItem.discountAmount = 0;
      updatedItem.discountReason = "";
    }
    newItems[index] = updatedItem;
    const { recalculated, totalAmount } = recalcItemsWithCurrency(newItems);
    setEditData({
      ...editData,
      items: recalculated,
      amount: totalAmount,
    });
  };

  const addItem = () => {
    const newItem = createEmptyItem(invoiceType);
    setEditData({
      ...editData,
      items: [...editData.items, newItem],
    });
  };

  const removeItem = (index: number) => {
    if (editData.items.length <= 1) return;
    const newItems = editData.items.filter((_: any, i: number) => i !== index);
    const { recalculated, totalAmount } = recalcItemsWithCurrency(newItems);
    setEditData({
      ...editData,
      items: recalculated,
      amount: totalAmount,
    });
  };

  const addCharge = () => {
    setEditData({
      ...editData,
      additionalCharges: [
        ...editData.additionalCharges,
        { name: "", amount: 0 },
      ],
    });
  };

  const removeCharge = (index: number) => {
    setEditData({
      ...editData,
      additionalCharges: editData.additionalCharges.filter(
        (_: any, i: number) => i !== index,
      ),
    });
  };

  const handleChargeChange = (index: number, field: string, value: any) => {
    const newCharges = [...editData.additionalCharges];
    newCharges[index] = {
      ...newCharges[index],
      [field]: field === "amount" ? parseFloat(value) || 0 : value,
    };
    setEditData({ ...editData, additionalCharges: newCharges });
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const currency: InvoiceCurrency = editData.currency === "USD" ? "USD" : "MMK";
      setSaveError("");
      if (isHardware) {
        if (currency === "USD" && !(editData.exchangeRate > 0)) {
          setSaveError("Enter the USD exchange rate for payment in MMK.");
          return;
        }
        const error = !editData.companyName.trim()
          ? "Enter a company name."
          : hardwareError(editData.items, currency);
        if (error) {
          setSaveError(error);
          return;
        }
      }
      const { recalculated: filteredItems } = recalcItemsWithCurrency(
        editData.items.filter((item: InvoiceItem) => item.description.trim()), currency,
      );

      const calculatedTotals = calculateInvoiceTotals({
        items: filteredItems,
        discountType: editData.discountType,
        discountValue: editData.discountValue,
        platformFeeRate: editData.platformFeeRate || 0,
        additionalCharges: editData.additionalCharges || [],
        currency,
      });

      const payload = {
        ...editData,
        clientId: editData.clientId || undefined,
        type: invoiceType,
        serviceType: invoiceType === "service_fee" ? serviceType : undefined,
        items: filteredItems,
        amount: calculatedTotals.subtotal,
        discountType: editData.discountType || "none",
        discountValue: editData.discountType === "none" ? 0 : editData.discountValue || 0,
        discountReason:
          editData.discountType === "none" ? "" : (editData.discountReason || "").trim(),
        platformFee: calculatedTotals.platformFee,
        platformFeeRate: editData.platformFeeRate || 0,
        date: editData.date ? new Date(editData.date).toISOString() : undefined,
        dueDate: editData.dueDate
          ? new Date(editData.dueDate).toISOString()
          : undefined,
        serviceStartDate: editData.serviceStartDate
          ? new Date(editData.serviceStartDate).toISOString()
          : undefined,
        serviceEndDate: editData.serviceEndDate
          ? new Date(editData.serviceEndDate).toISOString()
          : undefined,
      };

      if (isNew) {
        const created = await invoiceService.createInvoice(payload);
        setInvoice(created);
        setEditData(buildEditDataFromInvoice(created));
        navigate(`/invoices/${created._id}`, { replace: true });
      } else if (id) {
        const updated = await invoiceService.updateInvoice(id, payload);
        setInvoice(updated);
        setEditData(buildEditDataFromInvoice(updated));
        setUpdateSuccess(true);
        setTimeout(() => setUpdateSuccess(false), 3000);
      }
      setIsEditing(false);
    } catch (error) {
      setSaveError("Unable to save this invoice. Check the details and try again.");
      console.error("Error saving invoice:", error);
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setSaveError("");
    if (isNew) {
      navigate("/invoices");
      return;
    }
    if (invoice) {
      setEditData(buildEditDataFromInvoice(invoice));
    }
    setIsEditing(false);
  };

  const toggleCustomerStatus = () => {
    if (!invoice) return;
    if (invoice.paymentStatus === "Received") {
      invoiceService
        .updateInvoiceStatus(invoice._id, { paymentStatus: "Pending" })
        .then(setInvoice);
    } else {
      setPaymentAmount(defaultPaymentAmountMMK);
      setIsModalOpen(true);
    }
  };

  const handleConfirmPayment = async () => {
    if (!invoice) return;
    try {
      const data = {
        channel: paymentMethod,
        amount: paymentAmount || defaultPaymentAmountMMK,
        senderName: senderName || invoice.companyName,
        dateTime: new Date(paymentDate).toISOString(),
        note: additionalNote,
      };
      const updated = await invoiceService.confirmPayment(invoice._id, data);
      setInvoice(updated);
      setIsModalOpen(false);
      setAdditionalNote("");
    } catch (error) {
      console.error("Error confirming payment:", error);
    }
  };

  // const handleLock = async () => {
  //   if (!invoice) return;
  //   try {
  //     const updated = await invoiceService.lockInvoice(invoice._id);
  //     setInvoice(updated);
  //   } catch (error) {
  //     console.error("Error locking invoice:", error);
  //   }
  // };

  const handleUnlock = async () => {
    if (!invoice) return;
    try {
      const updated = await invoiceService.unlockInvoice(invoice._id);
      setInvoice(updated);
    } catch (error) {
      console.error("Error unlocking invoice:", error);
    }
  };

  const handleDelete = async () => {
    if (!invoice) return;
    try {
      await invoiceService.deleteInvoice(invoice._id);
      navigate("/invoices");
    } catch (error) {
      console.error("Error deleting invoice:", error);
    }
  };

  if (loading)
    return (
      <div className="text-center py-20 text-slate-500 font-medium">
        Loading invoice details...
      </div>
    );

  const isReceipt = invoice?.paymentStatus === "Received";
  const isLocked = invoice?.isLocked || false;
  const canEdit = !isLocked && !isNew;

  const displayData = isNew || isEditing ? editData : invoice || editData;
  const displayCurrency: InvoiceCurrency =
    displayData.currency === "USD" ? "USD" : "MMK";
  const columns = isHardware
    ? ["PRODUCT", "QTY", "UNIT PRICE", "TOTAL (" + displayCurrency + ")"]
    : invoiceType === "service_fee"
      ? ["DESCRIPTION", "START", "END", displayCurrency]
      : ["DESCRIPTION", "PAYMENT TERM", displayCurrency];
  const totals = calculateInvoiceTotals({
    items: displayData.items,
    amount: displayData.amount,
    discountType: displayData.discountType,
    discountValue: displayData.discountValue,
    discountAmount: displayData.discountAmount,
    platformFeeRate: displayData.platformFeeRate,
    platformFee: displayData.platformFee,
    additionalCharges: displayData.additionalCharges,
    currency: displayCurrency,
  });
  const subtotal = totals.subtotal;
  const invoiceDiscountAmount = totals.discountAmount;
  const grandTotal = totals.grandTotal;
  const defaultPaymentAmountMMK =
    displayCurrency === "USD" && (displayData.exchangeRate || 0) > 0
      ? Math.round(grandTotal * (displayData.exchangeRate || 0))
      : grandTotal;
  const invoiceDiscountMeta = formatDiscountLabel(
    displayData.discountType,
    displayData.discountValue,
    invoiceDiscountAmount,
    displayData.discountReason,
    displayCurrency,
  );

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "N/A";
    return new Date(dateStr).toLocaleDateString("en-GB");
  };

  const inputClasses =
    "block w-full border border-slate-200 rounded-lg shadow-sm p-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm transition-all bg-white";
  const labelClasses =
    "block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1";
  const valueClasses = "text-sm font-semibold text-slate-900";

  return (
    <div
      className={`mx-auto pb-20 transition-all duration-300 ${showPreview ? "max-w-[1500px]" : "max-w-3xl"}`}
    >
      {/* Top Nav */}
      <div className="flex items-center justify-between mb-5">
        <button
          onClick={() => navigate("/invoices")}
          className="inline-flex items-center text-sm text-slate-500 hover:text-indigo-600 transition-colors font-semibold"
        >
          <ArrowLeft className="mr-1 h-4 w-4" /> Back to Invoices
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-tight mr-2">
            Invoice
          </span>
          <span className="text-sm font-bold text-indigo-600 bg-indigo-100 px-3 py-1 rounded-lg">
            {isNew ? "NEW" : invoice?.invoiceNumber}
          </span>
        </div>
      </div>

      {/* Type Picker for new invoices */}
      {isNew && !invoiceType && (
        <InvoiceTypePicker
          onSelect={(type) => {
            setInvoiceType(type);
            setEditData({
              clientId: "",
              companyName: "",
              contactPerson: "",
              contactInfo: "",
              projectId: "",
              items: [createEmptyItem(type)],
              amount: 0,
              discountType: "none" as DiscountType,
              discountValue: 0,
              discountReason: "",
              currency: "MMK",
              exchangeRate: 0,
              platformFeeRate: 0,
              additionalCharges: [],
              date: new Date().toISOString().split("T")[0],
              dueDate: "",
              serviceStartDate: "",
              serviceEndDate: "",
              paymentMethod: "KBZPay (Kpay)",
            });
          }}
        />
      )}

      {/* Success Toast */}
      {updateSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl px-4 py-3 flex items-center gap-2 mb-5 animate-pulse">
          <CheckCircle size={16} />
          <span className="text-sm font-semibold">
            Invoice updated successfully!
          </span>
        </div>
      )}

      {/* Main content - only show when type is selected (new) or existing invoice */}
      {(invoiceType || !isNew) && (
        <div
          className={`grid gap-6 items-start transition-all duration-300 ${showPreview ? "grid-cols-1 xl:grid-cols-12" : "grid-cols-1"}`}
        >
          {/* Left Column: Controls + Data */}
          <div className={`space-y-5 ${showPreview ? "xl:col-span-4" : ""}`}>
            {/* Admin Controls Card */}
            {!isNew && invoice && (
              <div className="bg-white border border-indigo-200 rounded-2xl shadow-sm">
                <div className="bg-indigo-50 px-5 py-2.5 border-b border-indigo-200 flex justify-between items-center rounded-t-2xl">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[10px] font-bold text-indigo-700 uppercase tracking-widest">
                      Admin Controls
                    </h3>
                    {isLocked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">
                        Locked
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {isLocked ? (
                      <button
                        onClick={handleUnlock}
                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 hover:bg-red-200 transition-all"
                      >
                        Unlock
                      </button>
                    ) : (
                      <button
                        onClick={() => setIsEditing(!isEditing)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded transition-all ${isEditing ? "bg-red-500 text-white" : "bg-indigo-100 text-indigo-700 hover:bg-indigo-200"}`}
                      >
                        {isEditing ? "Cancel Edit" : "Edit"}
                      </button>
                    )}
                  </div>
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`p-1.5 rounded-lg ${isReceipt ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"}`}
                      >
                        <CreditCard size={15} />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">
                          Customer Payment
                        </p>
                        <p className="text-xs font-bold text-slate-900">
                          {invoice.paymentStatus}
                        </p>
                      </div>
                    </div>
                    {(!isReceipt || isEditing) && (
                      <button
                        onClick={toggleCustomerStatus}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all shadow-sm ${isReceipt ? "bg-white border border-red-200 text-red-600 hover:bg-red-50" : "bg-indigo-600 text-white hover:bg-indigo-700"}`}
                      >
                        {isReceipt ? "Mark Pending" : "Mark Received"}
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => setShowPreview(!showPreview)}
                    className={`w-full inline-flex items-center justify-center px-5 py-2.5 border border-transparent shadow-md text-sm font-bold rounded-xl transition-all duration-300 mt-1 ${showPreview ? "bg-slate-700 text-white hover:bg-slate-800" : "bg-gradient-to-r from-indigo-600 to-emerald-600 text-white hover:from-indigo-700 hover:to-emerald-700 hover:shadow-lg"}`}
                  >
                    {showPreview ? (
                      <>
                        <EyeOff className="mr-2 h-4 w-4" /> Hide Preview
                      </>
                    ) : (
                      <>
                        <Eye className="mr-2 h-4 w-4" /> Generate Preview
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Invoice Data Card */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex justify-between items-center">
                <h2 className="text-sm font-bold text-slate-900">
                  {isNew ? "New Invoice" : "Invoice Details"}
                </h2>
                <div className="flex items-center gap-2">
                  {!isEditing && canEdit && (
                    <button
                      onClick={() => setIsEditing(true)}
                      className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold text-indigo-600 bg-indigo-100 hover:bg-indigo-200 transition-all gap-1"
                    >
                      <Pencil size={12} /> Edit
                    </button>
                  )}
                  {!isNew && (
                    <button
                      onClick={() => setShowDeleteConfirm(true)}
                      className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 transition-all gap-1"
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  )}
                  {isLocked && !isNew && (
                    <span className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-bold text-red-600 bg-red-50 gap-1">
                      Locked
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4">
                {isEditing ? (
                  <div className="space-y-4">
                    {/* Client Selection */}
                    <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                      <h3 className="text-xs font-bold text-slate-700 mb-3">
                        Client
                      </h3>
                      <div className="space-y-2.5">
                        <div>
                          <label className={labelClasses}>Select Client</label>
                          <select
                            className={inputClasses}
                            value={editData.clientId}
                            onChange={(e) => handleClientSelect(e.target.value)}
                          >
                            <option value="">-- Select Client --</option>
                            {clients.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.companyName} - {c.contactPerson}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className={labelClasses}>Company Name</label>
                          <input
                            type="text"
                            className={inputClasses}
                            value={editData.companyName}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                companyName: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className={labelClasses}>
                              Contact Person
                            </label>
                            <input
                              type="text"
                              className={inputClasses}
                              value={editData.contactPerson}
                              onChange={(e) =>
                                setEditData({
                                  ...editData,
                                  contactPerson: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div>
                            <label className={labelClasses}>Contact Info</label>
                            <input
                              type="text"
                              className={inputClasses}
                              value={editData.contactInfo}
                              onChange={(e) =>
                                setEditData({
                                  ...editData,
                                  contactInfo: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>
                        <div>
                          <label className={labelClasses}>Project ID</label>
                          <input
                            type="text"
                            className={inputClasses}
                            value={editData.projectId || ""}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                projectId: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>

                    {/* Service Fee Sub-Type */}
                    {invoiceType === "service_fee" && (
                      <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                        <h3 className="text-xs font-bold text-slate-700 mb-3">
                          Service Type
                        </h3>
                        <select
                          className={inputClasses}
                          value={serviceType}
                          onChange={(e) =>
                            setServiceType(e.target.value as ServiceFeeType)
                          }
                        >
                          <option value="server">Server Fee</option>
                          <option value="domain">Domain Fee</option>
                          <option value="maintenance">Maintenance Fee</option>
                        </select>
                      </div>
                    )}

                    {/* Service Items */}
                    <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-xs font-bold text-slate-700">
                          {isHardware ? "Products" : invoiceType === "service_fee"
                            ? "Service Details"
                            : "Service Items"}
                        </h3>
                        <button
                          onClick={addItem}
                          className="inline-flex items-center px-2 py-1 rounded text-[10px] font-bold text-indigo-600 bg-indigo-100 hover:bg-indigo-200 gap-1"
                        >
                          <Plus size={10} /> {isHardware ? "Add Product" : "Add Item"}
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {editData.items?.map((item: InvoiceItem, i: number) => {
                          const editCurrency: InvoiceCurrency =
                            editData.currency === "USD" ? "USD" : "MMK";
                          const computed = calculateItemPricing(item, editCurrency);
                          const itemOrig = getItemOriginalAmount(computed);
                          return (
                            <div
                              key={i}
                              className="flex gap-2 items-start p-2.5 bg-white rounded-lg border border-slate-100"
                            >
                              <div className="min-w-0 flex-1 space-y-2">
                                <input
                                  type="text"
                                  placeholder={isHardware ? "Product name / description" : "Description"}
                                  className="w-full border border-slate-200 rounded px-2 py-1.5 text-xs"
                                  value={item.description}
                                  onChange={(e) =>
                                    handleItemChange(
                                      i,
                                      "description",
                                      e.target.value,
                                    )
                                  }
                                />
                                {isHardware ? (
                                  <HardwareFields item={item} currency={editCurrency}
                                    onChange={(field, value) => handleItemChange(i, field, value)} />
                                ) : invoiceType === "service_fee" ? (
                                  <div className="flex gap-2">
                                    <div className="flex-1">
                                      <label className="text-[9px] text-slate-400 font-medium mb-0.5 block">
                                        Start Date
                                      </label>
                                      <input
                                        type="date"
                                        className="w-full border border-slate-200 rounded px-2 py-1.5 text-xs"
                                        value={
                                          item.startDate
                                            ? new Date(item.startDate)
                                                .toISOString()
                                                .split("T")[0]
                                            : ""
                                        }
                                        onChange={(e) =>
                                          handleItemChange(
                                            i,
                                            "startDate",
                                            e.target.value,
                                          )
                                        }
                                      />
                                    </div>
                                    <div className="flex-1">
                                      <label className="text-[9px] text-slate-400 font-medium mb-0.5 block">
                                        End Date
                                      </label>
                                      <input
                                        type="date"
                                        className="w-full border border-slate-200 rounded px-2 py-1.5 text-xs"
                                        value={
                                          item.endDate
                                            ? new Date(item.endDate)
                                                .toISOString()
                                                .split("T")[0]
                                            : ""
                                        }
                                        onChange={(e) =>
                                          handleItemChange(
                                            i,
                                            "endDate",
                                            e.target.value,
                                          )
                                        }
                                      />
                                    </div>
                                    <div className="w-28">
                                      <label className="text-[9px] text-slate-400 font-medium mb-0.5 block">
                                        {editCurrency === "USD"
                                          ? "Price (USD)"
                                          : "Price (MMK)"}
                                      </label>
                                      <input
                                        type="number"
                                        min="0"
                                        step={editCurrency === "USD" ? "0.01" : "1"}
                                        placeholder="Amount"
                                        className="w-full border border-slate-200 rounded px-2 py-1.5 text-xs"
                                        value={itemOrig || ""}
                                        onChange={(e) =>
                                          handleItemChange(
                                            i,
                                            "originalAmount",
                                            parseFloat(e.target.value) || 0,
                                          )
                                        }
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      placeholder="Payment Term"
                                      className="flex-1 border border-slate-200 rounded px-2 py-1.5 text-xs"
                                      value={item.paymentTerm || ""}
                                      onChange={(e) =>
                                        handleItemChange(
                                          i,
                                          "paymentTerm",
                                          e.target.value,
                                        )
                                      }
                                    />
                                    <input
                                      type="number"
                                      min="0"
                                      step={editCurrency === "USD" ? "0.01" : "1"}
                                      placeholder="Price"
                                      className="w-28 border border-slate-200 rounded px-2 py-1.5 text-xs"
                                      value={itemOrig || ""}
                                      onChange={(e) =>
                                        handleItemChange(
                                          i,
                                          "originalAmount",
                                          parseFloat(e.target.value) || 0,
                                        )
                                      }
                                    />
                                    <span className="text-xs font-bold text-slate-700 self-center whitespace-nowrap">
                                      {editCurrency}
                                    </span>
                                  </div>
                                )}

                                {/* Item-level FOC & Discount Controls */}
                                <div className="pt-1.5 border-t border-slate-100 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleItemChange(i, "isFoc", !item.isFoc)
                                      }
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold border transition-all ${
                                        item.isFoc
                                          ? "bg-emerald-50 border-emerald-300 text-emerald-700 shadow-2xs"
                                          : "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                                      }`}
                                    >
                                      <Gift size={11} />
                                      FOC
                                    </button>

                                    {!item.isFoc && (
                                      <>
                                        <select
                                          className="border border-slate-200 rounded px-2 py-1 text-[11px] bg-white text-slate-700"
                                          value={item.discountType || "none"}
                                          onChange={(e) =>
                                            handleItemChange(
                                              i,
                                              "discountType",
                                              e.target.value as DiscountType,
                                            )
                                          }
                                        >
                                          <option value="none">No Discount</option>
                                          <option value="fixed">
                                            Discount ({editCurrency})
                                          </option>
                                          <option value="percent">Discount (%)</option>
                                        </select>

                                        {item.discountType &&
                                          item.discountType !== "none" && (
                                            <input
                                              type="number"
                                              min="0"
                                              max={
                                                item.discountType === "percent"
                                                  ? 100
                                                  : undefined
                                              }
                                              step={
                                                item.discountType === "percent" ||
                                                editCurrency === "USD"
                                                  ? "0.01"
                                                  : "1"
                                              }
                                              placeholder={
                                                item.discountType === "percent"
                                                  ? "%"
                                                  : editCurrency
                                              }
                                              className="w-24 border border-slate-200 rounded px-2 py-1 text-[11px]"
                                              value={item.discountValue || ""}
                                              onChange={(e) =>
                                                handleItemChange(
                                                  i,
                                                  "discountValue",
                                                  parseFloat(e.target.value) || 0,
                                                )
                                              }
                                            />
                                          )}
                                      </>
                                    )}

                                    <div className="ml-auto flex items-center gap-1.5 text-[11px]">
                                      {computed.isFoc ? (
                                        <>
                                          {itemOrig > 0 && (
                                            <span className="line-through text-slate-400">
                                              {formatMoney(itemOrig, editCurrency)}
                                            </span>
                                          )}
                                          <span className="font-bold text-emerald-600">
                                            FOC
                                          </span>
                                        </>
                                      ) : (computed.discountAmount || 0) > 0 ? (
                                        <>
                                          <span className="line-through text-slate-400">
                                            {formatMoney(itemOrig, editCurrency)}
                                          </span>
                                          <span className="font-bold text-indigo-600">
                                            {formatMoney(computed.amount, editCurrency)}
                                          </span>
                                        </>
                                      ) : isHardware ? (
                                        <span className="font-bold text-teal-700">
                                          Total {formatMoney(computed.amount, editCurrency)}
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>

                                  {!item.isFoc &&
                                    item.discountType &&
                                    item.discountType !== "none" && (
                                      <input
                                        type="text"
                                        placeholder="Discount reason (optional)"
                                        className="w-full border border-slate-200 rounded px-2 py-1 text-[11px] bg-slate-50/50"
                                        value={item.discountReason || ""}
                                        onChange={(e) =>
                                          handleItemChange(
                                            i,
                                            "discountReason",
                                            e.target.value,
                                          )
                                        }
                                      />
                                    )}
                                </div>
                              </div>
                              <button
                                aria-label={isHardware ? `Remove product ${i + 1}` : `Remove item ${i + 1}`}
                              onClick={() => removeItem(i)}
                                className="p-1 text-red-400 hover:text-red-600 mt-1"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Financials */}
                    <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                      <h3 className="text-xs font-bold text-slate-700 mb-3">
                        Financials
                      </h3>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClasses}>Invoice Date</label>
                          <input
                            type="date"
                            className={inputClasses}
                            value={editData.date}
                            onChange={(e) =>
                              setEditData({ ...editData, date: e.target.value })
                            }
                          />
                        </div>
                        <div>
                          <label className={labelClasses}>Due Date</label>
                          <input
                            type="date"
                            className={inputClasses}
                            value={editData.dueDate}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                dueDate: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div>
                          <label className={labelClasses}>Currency</label>
                          <select
                            className={inputClasses}
                            value={editData.currency}
                            onChange={(e) => {
                              const nextCurrency: InvoiceCurrency =
                                e.target.value === "USD" ? "USD" : "MMK";
                              const { recalculated, totalAmount } =
                                recalcItemsWithCurrency(
                                  editData.items || [],
                                  nextCurrency,
                                );
                              setEditData({
                                ...editData,
                                currency: nextCurrency,
                                items: recalculated,
                                amount: totalAmount,
                                exchangeRate:
                                  nextCurrency === "MMK"
                                    ? 0
                                    : editData.exchangeRate,
                              });
                            }}
                          >
                            <option value="MMK">MMK (Myanmar Kyat)</option>
                            <option value="USD">USD (US Dollar)</option>
                          </select>
                        </div>
                        {editData.currency === "USD" && (
                          <div>
                            <label className={labelClasses}>
                              Exchange Rate (1 USD = ? MMK)
                            </label>
                            <input
                              type="number"
                              min="0"
                              className={inputClasses}
                              value={editData.exchangeRate || ""}
                              onChange={(e) =>
                                setEditData({
                                  ...editData,
                                  exchangeRate: parseFloat(e.target.value) || 0,
                                })
                              }
                              placeholder="e.g. 4490"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Whole-Invoice Discount */}
                    <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                          <Tag size={12} className="text-indigo-500" />
                          Invoice Discount (Optional)
                        </h3>
                        {invoiceDiscountAmount > 0 && (
                          <span className="text-[11px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-md">
                            -{formatMoney(invoiceDiscountAmount, displayCurrency)}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className={labelClasses}>Discount Type</label>
                          <select
                            className={inputClasses}
                            value={editData.discountType || "none"}
                            onChange={(e) => {
                              const nextType = e.target.value as DiscountType;
                              setEditData({
                                ...editData,
                                discountType: nextType,
                                discountValue:
                                  nextType === "none" ? 0 : editData.discountValue,
                                discountReason:
                                  nextType === "none" ? "" : editData.discountReason,
                              });
                            }}
                          >
                            <option value="none">No Discount</option>
                            <option value="fixed">
                              Fixed Amount ({displayCurrency})
                            </option>
                            <option value="percent">Percentage (%)</option>
                          </select>
                        </div>
                        {editData.discountType &&
                          editData.discountType !== "none" && (
                            <div>
                              <label className={labelClasses}>
                                {editData.discountType === "percent"
                                  ? "Discount (%)"
                                  : `Discount (${displayCurrency})`}
                              </label>
                              <input
                                type="number"
                                min="0"
                                max={
                                  editData.discountType === "percent"
                                    ? 100
                                    : undefined
                                }
                                step={
                                  editData.discountType === "percent" ||
                                  displayCurrency === "USD"
                                    ? "0.01"
                                    : "1"
                                }
                                className={inputClasses}
                                value={editData.discountValue || ""}
                                onChange={(e) =>
                                  setEditData({
                                    ...editData,
                                    discountValue:
                                      parseFloat(e.target.value) || 0,
                                  })
                                }
                                placeholder={
                                  editData.discountType === "percent"
                                    ? "e.g. 10"
                                    : "e.g. 50000"
                                }
                              />
                            </div>
                          )}
                      </div>
                      {editData.discountType && editData.discountType !== "none" && (
                        <div className="mt-2.5">
                          <label className={labelClasses}>
                            Reason / Label (Optional)
                          </label>
                          <input
                            type="text"
                            className={inputClasses}
                            value={editData.discountReason || ""}
                            onChange={(e) =>
                              setEditData({
                                ...editData,
                                discountReason: e.target.value,
                              })
                            }
                            placeholder="e.g. Early Bird Discount, Returning Client"
                          />
                        </div>
                      )}
                    </div>

                    {/* Additional Charges */}
                    <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                      <div className="flex items-center justify-between mb-3">
                        <h3 className="text-xs font-bold text-slate-700">
                          Additional Charges
                        </h3>
                        <button
                          onClick={addCharge}
                          className="inline-flex items-center px-2 py-1 rounded text-[10px] font-bold text-indigo-600 bg-indigo-100 hover:bg-indigo-200 gap-1"
                        >
                          <Plus size={10} /> Add
                        </button>
                      </div>
                      {editData.additionalCharges?.map(
                        (charge: any, i: number) => (
                          <div key={i} className="flex gap-2 items-center mb-2">
                            <input
                              type="text"
                              placeholder="Charge name"
                              className="flex-1 border border-slate-200 rounded px-2 py-1.5 text-xs"
                              value={charge.name}
                              onChange={(e) =>
                                handleChargeChange(i, "name", e.target.value)
                              }
                            />
                            <input
                              type="number"
                              min="0"
                              placeholder="Amount"
                              className="w-28 border border-slate-200 rounded px-2 py-1.5 text-xs"
                              value={charge.amount}
                              onChange={(e) =>
                                handleChargeChange(i, "amount", e.target.value)
                              }
                            />
                            <button
                              onClick={() => removeCharge(i)}
                              className="p-1 text-red-400 hover:text-red-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ),
                      )}
                    </div>

                    {/* Summary */}
                    <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500 text-xs">
                          Subtotal (Items)
                        </span>
                        <span className="font-bold text-slate-700">
                          {formatMoney(subtotal, displayCurrency)}
                        </span>
                      </div>
                      {invoiceDiscountAmount > 0 && (
                        <div className="flex items-center justify-between text-sm mt-1">
                          <span className="text-rose-600 text-xs">
                            Discount
                            {invoiceDiscountMeta
                              ? ` (${invoiceDiscountMeta})`
                              : ""}
                          </span>
                          <span className="font-semibold text-rose-600">
                            -{formatMoney(invoiceDiscountAmount, displayCurrency)}
                          </span>
                        </div>
                      )}
                      {editData.additionalCharges
                        ?.filter((c: any) => c.name)
                        .map((c: any, i: number) => (
                          <div
                            key={i}
                            className="flex items-center justify-between text-sm mt-1"
                          >
                            <span className="text-slate-500 text-xs">
                              {c.name}
                            </span>
                            <span className="font-semibold text-slate-700">
                              +{(c.amount || 0).toLocaleString()} MMK
                            </span>
                          </div>
                        ))}
                      {editData.currency === "USD" &&
                        editData.exchangeRate > 0 && (
                          <>
                            <div className="flex items-center justify-between text-sm mt-1">
                              <span className="text-slate-500 text-xs">
                                Exchange Rate
                              </span>
                              <span className="font-semibold text-slate-700">
                                1 USD = {editData.exchangeRate.toLocaleString()}{" "}
                                MMK
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-sm mt-1">
                              <span className="text-slate-500 text-xs">
                                Total in MMK
                              </span>
                              <span className="font-semibold text-slate-700">
                                {Math.round(
                                  grandTotal * editData.exchangeRate,
                                ).toLocaleString()}{" "}
                                MMK
                              </span>
                            </div>
                          </>
                        )}
                      <div className="flex items-center justify-between text-sm mt-2 pt-2 border-t border-indigo-200">
                        <span className="font-bold text-slate-800 text-xs uppercase">
                          Grand Total
                        </span>
                        <span className="font-extrabold text-indigo-600">
                          {formatMoney(grandTotal, displayCurrency)}
                        </span>
                      </div>
                    </div>

                    {saveError && <p role="alert" className="text-xs font-medium text-red-600">{saveError}</p>}
                    {/* Save/Cancel */}
                    <div className="flex gap-3 pt-2">
                      <button
                        onClick={handleCancelEdit}
                        className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50 transition-all"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex-1 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-600/20 transition-all disabled:opacity-50"
                      >
                        {saving ? (
                          "Saving..."
                        ) : (
                          <>
                            <Save className="inline mr-1 h-4 w-4" />{" "}
                            {isNew ? "Create Invoice" : "Save Changes"}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                      <h3 className="text-xs font-bold text-slate-700 mb-2">
                        Client
                      </h3>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className={labelClasses}>Company</p>
                          <p className={valueClasses}>
                            {displayData.companyName}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${displayData.status === "Paid" ? "bg-emerald-100 text-emerald-700" : displayData.status === "Sent" ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-700"}`}
                        >
                          {displayData.status}
                        </span>
                      </div>
                      <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
                        <div>
                          <p className={labelClasses}>Contact</p>
                          <p className="text-xs font-semibold text-slate-700">
                            {displayData.contactPerson}{" "}
                            {displayData.contactInfo
                              ? `(${displayData.contactInfo})`
                              : ""}
                          </p>
                        </div>
                        {displayData.projectId && (
                          <div className="text-right">
                            <p className={labelClasses}>Project ID</p>
                            <p className="text-xs font-semibold text-indigo-600">
                              {displayData.projectId}
                            </p>
                          </div>
                        )}
                      </div>
                      {invoice?.paymentDetails && (
                        <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
                          <div>
                            <p className={labelClasses}>Payment Method</p>
                            <p className="text-xs font-semibold text-slate-700">
                              {invoice.paymentDetails.channel}
                            </p>
                          </div>
                          {invoice.paymentDetails.note && (
                            <div className="text-right">
                              <p className={labelClasses}>Note</p>
                              <p className="text-xs text-slate-500 italic">
                                "{invoice.paymentDetails.note}"
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                      <h3 className="text-xs font-bold text-slate-700 mb-2">
                        {isHardware ? "Products" : "Service Items"}
                      </h3>
                      {displayData.items
                        ?.filter((i: InvoiceItem) => i.description)
                        .map((item: InvoiceItem, i: number) => {
                          const computed = calculateItemPricing(item, displayCurrency);
                          const itemOrig = getItemOriginalAmount(computed);
                          const itemDiscMeta = formatDiscountLabel(
                            computed.discountType,
                            computed.discountValue,
                            computed.discountAmount,
                            computed.discountReason,
                            displayCurrency,
                          );
                          return (
                            <div
                              key={i}
                              className="flex items-start justify-between gap-2 py-1.5 border-b border-slate-50 last:border-0"
                            >
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-xs font-semibold text-slate-800">
                                    {item.description}
                                  </p>
                                  {computed.isFoc && (
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700">
                                      FOC
                                    </span>
                                  )}
                                </div>
                                {isHardware ? (
                                    <>
                                      <p className="text-xs text-slate-500">
                                        {item.quantity} {item.unitType} × {formatMoney(item.unitPrice ?? 0, displayCurrency)}
                                      </p>
                                      <HardwareNotes item={item} />
                                    </>
                                  ) : (
                                    <p className="text-[10px] text-slate-400">{item.paymentTerm || "-"}</p>
                                  )}
                                {!computed.isFoc && (computed.discountAmount || 0) > 0 && (
                                  <p className="text-[10px] text-rose-500 font-medium">
                                    Discount: -{itemDiscMeta}
                                  </p>
                                )}
                              </div>
                              <div className="text-right shrink-0">
                                {computed.isFoc ? (
                                  <div className="flex flex-col items-end">
                                    {itemOrig > 0 && (
                                      <span className="text-[10px] line-through text-slate-400">
                                        {formatMoney(itemOrig, displayCurrency)}
                                      </span>
                                    )}
                                    <span className="text-xs font-bold text-emerald-600">
                                      FOC
                                    </span>
                                  </div>
                                ) : (computed.discountAmount || 0) > 0 ? (
                                  <div className="flex flex-col items-end">
                                    <span className="text-[10px] line-through text-slate-400">
                                      {formatMoney(itemOrig, displayCurrency)}
                                    </span>
                                    <span className="text-xs font-bold text-slate-700">
                                      {formatMoney(computed.amount, displayCurrency)}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-xs font-bold text-slate-700">
                                    {formatMoney(computed.amount, displayCurrency)}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      {(!displayData.items ||
                        displayData.items.filter(
                          (i: InvoiceItem) => i.description,
                        ).length === 0) && (
                          <p className="text-xs text-slate-400 italic">
                            No items
                          </p>
                        )}
                    </div>

                    <div className="p-3 bg-slate-50/60 rounded-xl border border-slate-100">
                      <h3 className="text-xs font-bold text-slate-700 mb-2">
                        Summary
                      </h3>
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-500">Subtotal</span>
                          <span className="font-semibold">
                            {formatMoney(subtotal, displayCurrency)}
                          </span>
                        </div>
                        {invoiceDiscountAmount > 0 && (
                          <div className="flex justify-between text-xs">
                            <span className="text-rose-600">
                              Discount
                              {invoiceDiscountMeta
                                ? ` (${invoiceDiscountMeta})`
                                : ""}
                            </span>
                            <span className="font-semibold text-rose-600">
                              -{formatMoney(invoiceDiscountAmount, displayCurrency)}
                            </span>
                          </div>
                        )}
                        {displayData.additionalCharges
                          ?.filter((c: any) => c.name)
                          .map((c: any, i: number) => (
                            <div
                              key={i}
                              className="flex justify-between text-xs"
                            >
                              <span className="text-slate-500">{c.name}</span>
                              <span className="font-semibold">
                                +{(c.amount || 0).toLocaleString()} MMK
                              </span>
                            </div>
                          ))}
                        {displayData.currency === "USD" &&
                          displayData.exchangeRate > 0 && (
                            <>
                              <div className="flex justify-between text-xs">
                                <span className="text-slate-500">
                                  Exchange Rate
                                </span>
                                <span className="font-semibold">
                                  1 USD ={" "}
                                  {displayData.exchangeRate.toLocaleString()}{" "}
                                  MMK
                                </span>
                              </div>
                              <div className="flex justify-between text-xs">
                                <span className="text-slate-500">
                                  Total in MMK
                                </span>
                                <span className="font-semibold">
                                  {Math.round(
                                    grandTotal * displayData.exchangeRate,
                                  ).toLocaleString()}{" "}
                                  MMK
                                </span>
                              </div>
                            </>
                          )}
                        <div className="flex justify-between text-sm pt-2 border-t border-slate-200">
                          <span className="font-bold text-slate-800">
                            Grand Total
                          </span>
                          <span className="font-extrabold text-indigo-600">
                            {formatMoney(grandTotal, displayCurrency)}
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-slate-100">
                        <div>
                          <p className={labelClasses}>Invoice Date</p>
                          <p className="text-xs font-semibold">
                            {formatDate(displayData.date)}
                          </p>
                        </div>
                        <div>
                          <p className={labelClasses}>Due Date</p>
                          <p className="text-xs font-semibold">
                            {displayData.dueDate
                              ? formatDate(displayData.dueDate)
                              : "N/A"}
                          </p>
                        </div>
                        {invoiceType === "service_fee" && (
                          <div>
                            <p className={labelClasses}>Service Period</p>
                            <p className="text-xs font-semibold">
                              {displayData.serviceStartDate
                                ? formatDate(displayData.serviceStartDate)
                                : "N/A"}{" "}
                              -{" "}
                              {displayData.serviceEndDate
                                ? formatDate(displayData.serviceEndDate)
                                : "N/A"}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Preview */}
          {showPreview && (
            <div className="xl:col-span-8">
              <div className="space-y-3 animate-fadeIn xl:sticky xl:top-4">
                <div className="flex flex-wrap items-center justify-between bg-red border border-slate-200 rounded-2xl px-4 py-2.5 shadow-sm gap-2">
                  <div className="flex bg-slate-100 p-0.5 rounded-lg">
                    <button
                      onClick={() => setViewMode("invoice")}
                      className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all ${viewMode === "invoice" ? "bg-white shadow-sm text-indigo-600" : "text-slate-500 hover:text-slate-700"}`}
                    >
                      Invoice
                    </button>
                    <button
                      disabled={!isReceipt}
                      onClick={() => setViewMode("customer")}
                      className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all ${!isReceipt ? "opacity-50 cursor-not-allowed" : ""} ${viewMode === "customer" ? "bg-white shadow-sm text-indigo-600" : "text-slate-500 hover:text-slate-700"}`}
                    >
                      Receipt
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() =>
                        downloadAsImage(
                          "document-preview",
                          `${viewMode === "invoice" ? "Invoice" : "Receipt"}-${viewMode === "customer" ? `FIN-REC-${invoice?.invoiceNumber?.slice(-8) || "NEW"}` : invoice?.invoiceNumber || "NEW"}`,
                        )
                      }
                      className="inline-flex items-center px-3 py-1.5 border border-slate-300 shadow-sm text-[11px] font-bold rounded-lg text-slate-700 bg-white hover:bg-slate-50 transition-colors"
                    >
                      <ImageIcon className="mr-1 h-3 w-3 text-slate-400" /> PNG
                    </button>
                    <button
                      onClick={() =>
                        downloadAsPDF(
                          "document-preview",
                          `${viewMode === "invoice" ? "Invoice" : "Receipt"}-${viewMode === "customer" ? `FIN-REC-${invoice?.invoiceNumber?.slice(-8) || "NEW"}` : invoice?.invoiceNumber || "NEW"}`,
                        )
                      }
                      className="inline-flex items-center px-3 py-1.5 border border-transparent shadow-sm text-[11px] font-bold rounded-lg text-white bg-indigo-600 hover:bg-indigo-700 transition-colors"
                    >
                      <FileText className="mr-1 h-3 w-3" /> PDF
                    </button>
                  </div>
                </div>

                {/* Document Preview */}
                <div className="overflow-x-auto pb-8 rounded-2xl shadow-inner bg-slate-100/50">
                  <div className="min-w-max flex justify-center p-4 lg:p-0">
                    <div className="shadow-2xl rounded-sm overflow-hidden">
                      <div
                        id="document-preview"
                        className="relative bg-white print-surface"
                        style={{
                          padding: "40px 40px 0",
                          fontFamily: "'Poppins', sans-serif",
                          width: "800px",
                          minWidth: "800px",
                          minHeight: "1131px",
                          display: "flex",
                          flexDirection: "column",
                          color: "#1e293b",
                        }}
                      >
                        {/* Header */}
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: "0",
                          }}
                        >
                          <div>
                            <h1
                              style={{
                                fontSize: "36px",
                                fontWeight: 900,
                                color: "#007FFF",
                                margin: 0,
                                letterSpacing: "-1px",
                              }}
                            >
                              {viewMode === "invoice" ? "INVOICE" : "RECEIPT"}
                            </h1>
                            <p
                              style={{
                                fontSize: "12px",
                                color: "#6b7280",
                                margin: "2px 0 0",
                              }}
                            >
                              {isHardware ? "Hardware Sales" : "for the billing period"}
                            </p>
                          </div>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                            }}
                          >
                            <img
                              src="/invoice.png"
                              alt="OTAS"
                              style={{
                                width: "250px",
                                height: "80px",
                                objectFit: "contain",
                              }}
                            />
                          </div>
                        </div>

                        {/* Blue Divider */}
                        <div
                          style={{
                            height: "3px",
                            backgroundColor: "#007FFF",
                            marginBottom: "28px",
                            marginTop: "12px",
                          }}
                        />

                        {/* Invoice For / Invoice Details */}
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: "24px",
                          }}
                        >
                          <div>
                            <p
                              style={{
                                fontSize: "11px",
                                color: "#6b7280",
                                margin: "0 0 4px",
                                fontWeight: 600,
                              }}
                            >
                              {viewMode === "customer"
                                ? "Receipt From :"
                                : "Invoice For :"}
                            </p>
                            <p
                              style={{
                                fontSize: "18px",
                                fontWeight: 800,
                                color: "#1e293b",
                                margin: "0 0 4px",
                                lineHeight: 1.3,
                              }}
                            >
                              {displayData.companyName || "Client Name"}
                            </p>
                            {displayData.contactInfo && (
                              <p
                                style={{
                                  fontSize: "12px",
                                  color: "#374151",
                                  margin: 0,
                                }}
                              >
                                {displayData.contactInfo}
                              </p>
                            )}
                            {displayData.contactPerson && (
                              <p
                                style={{
                                  fontSize: "12px",
                                  color: "#374151",
                                  margin: "2px 0 0",
                                }}
                              >
                                {displayData.contactPerson}
                              </p>
                            )}
                          </div>
                          <div
                            style={{
                              textAlign: "right",
                              fontSize: "12px",
                              color: "#374151",
                            }}
                          >
                            <p
                              style={{
                                fontSize: "11px",
                                color: "#6b7280",
                                margin: "0 0 6px",
                                fontWeight: 600,
                              }}
                            >
                              {viewMode === "customer"
                                ? "Receipt Details :"
                                : ""}
                            </p>
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "flex-end",
                                gap: "12px",
                                marginBottom: "6px",
                              }}
                            >
                              <span
                                style={{ fontWeight: 600, color: "#6b7280" }}
                              >
                                {viewMode === "customer"
                                  ? "Receipt No"
                                  : "Invoice No"}
                              </span>
                              <span style={{ fontWeight: 600 }}>
                                {" "}
                                -{" "}
                                {viewMode === "customer"
                                  ? `FIN-REC-${invoice?.invoiceNumber?.slice(-8) || "NEW"}`
                                  : invoice?.invoiceNumber || "NEW"}
                              </span>
                            </div>
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "flex-end",
                                gap: "12px",
                                marginBottom: "6px",
                              }}
                            >
                              <span
                                style={{ fontWeight: 600, color: "#6b7280" }}
                              >
                                {viewMode === "customer"
                                  ? "Payment Date"
                                  : "Date"}
                              </span>
                              <span style={{ fontWeight: 600 }}>
                                {" "}
                                - {formatDate(viewMode === "customer" ? invoice?.paymentDetails?.dateTime || displayData.date : displayData.date)}
                              </span>
                            </div>
                            {viewMode !== "customer" && displayData.dueDate && (
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "flex-end",
                                  gap: "12px",
                                }}
                              >
                                <span
                                  style={{ fontWeight: 600, color: "#6b7280" }}
                                >
                                  Due Date
                                </span>
                                <span style={{ fontWeight: 600 }}>
                                  {" "}
                                  - {formatDate(displayData.dueDate)}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Billing Details */}
                        {viewMode !== "customer" && (
                          <div style={{ marginBottom: "28px" }}>
                            <p
                              style={{
                                fontSize: "12px",
                                fontWeight: 700,
                                color: "#374151",
                                margin: "0 0 6px",
                              }}
                            >
                              Billing Details :
                            </p>
                            <div
                              style={{
                                fontSize: "12px",
                                color: "#374151",
                                lineHeight: 1.8,
                              }}
                            >
                              <div style={{ display: "flex", gap: "12px" }}>
                                <span
                                  style={{
                                    fontWeight: 600,
                                    color: "#6b7280",
                                    minWidth: "130px",
                                  }}
                                >
                                  Company Name
                                </span>
                                <span style={{ fontWeight: 600 }}>
                                  {" "}
                                  - OTAS Tech Solutions
                                </span>
                              </div>
                              <div style={{ display: "flex", gap: "12px" }}>
                                <span
                                  style={{
                                    fontWeight: 600,
                                    color: "#6b7280",
                                    minWidth: "130px",
                                  }}
                                >
                                  Phone No.
                                </span>
                                <span style={{ fontWeight: 600 }}>
                                  {" "}
                                  - 09951207795
                                </span>
                              </div>
                              <div style={{ display: "flex", gap: "12px" }}>
                                <span
                                  style={{
                                    fontWeight: 600,
                                    color: "#6b7280",
                                    minWidth: "130px",
                                  }}
                                >
                                  Website
                                </span>
                                <span style={{ fontWeight: 600 }}>
                                  {" "}
                                  - www.otastechsolutions.com
                                </span>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Summary */}
                        <p
                          style={{
                            fontSize: "14px",
                            fontWeight: 900,
                            color: "#1e293b",
                            margin: "0 0 12px",
                            textTransform: "uppercase",
                          }}
                        >
                          Summary
                        </p>

                        {/* Summary Table */}
                        <table
                          style={{
                            width: "100%",
                            borderCollapse: "collapse",
                            marginBottom: "0",
                          }}
                        >
                          <thead>
                            <tr>
                              {columns.map((h, i) => {
                                const isLast = i === columns.length - 1;
                                return (
                                  <th
                                    key={h}
                                    style={{
                                      padding: "10px 12px",
                                      fontSize: "11px",
                                      fontWeight: 800,
                                      color: "#1e293b",
                                      textTransform: "uppercase",
                                      letterSpacing: "0.5px",
                                      textAlign: isLast ? "right" : "left",
                                      borderBottom: "2px solid #1e293b",
                                      borderTop: "none",
                                      borderLeft: "none",
                                      borderRight: "none",
                                      backgroundColor: "transparent",
                                    }}
                                  >
                                    {h}
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody>
                            {displayData.items
                              ?.filter((i: InvoiceItem) => i.description)
                              .map((item: InvoiceItem, idx: number) => {
                                const computed = calculateItemPricing(
                                  item,
                                  displayCurrency,
                                );
                                const itemOrig = getItemOriginalAmount(computed);
                                const itemDiscMeta = formatDiscountLabel(
                                  computed.discountType,
                                  computed.discountValue,
                                  computed.discountAmount,
                                  computed.discountReason,
                                  displayCurrency,
                                );
                                return (
                                  <tr key={idx}>
                                    <td
                                      style={{
                                        padding: "14px 12px",
                                        fontSize: "12px",
                                        color: "#374151",
                                        borderBottom: "1px solid #e5e7eb",
                                        borderLeft: "none",
                                        borderRight: "none",
                                        borderTop: "none",
                                        verticalAlign: "top",
                                        lineHeight: 1.5,
                                      }}
                                    >
                                      <div style={{ overflowWrap: "anywhere" }}>{item.description}</div>
                                      {isHardware && <HardwareNotes item={item} />}
                                      {!computed.isFoc &&
                                        (computed.discountAmount || 0) > 0 && (
                                          <div
                                            style={{
                                              fontSize: "10px",
                                              color: "#6b7280",
                                              marginTop: "2px",
                                            }}
                                          >
                                            Discount: -{itemDiscMeta}
                                          </div>
                                        )}
                                    </td>
                                    {isHardware ? (
                                      <>
                                        <td style={{ padding: "14px 12px", fontSize: "12px", verticalAlign: "top", whiteSpace: "nowrap", borderBottom: "1px solid #e5e7eb" }}>
                                          {item.quantity} {item.unitType}
                                        </td>
                                        <td style={{ padding: "14px 12px", fontSize: "12px", verticalAlign: "top", whiteSpace: "nowrap", borderBottom: "1px solid #e5e7eb" }}>
                                          {formatMoney(item.unitPrice ?? 0, displayCurrency)}
                                        </td>
                                      </>
                                    ) : invoiceType === "service_fee" ? (
                                      <>
                                        <td
                                          style={{
                                            padding: "14px 12px",
                                            fontSize: "12px",
                                            color: "#374151",
                                            borderBottom: "1px solid #e5e7eb",
                                            borderLeft: "none",
                                            borderRight: "none",
                                            borderTop: "none",
                                            verticalAlign: "top",
                                          }}
                                        >
                                          {item.startDate
                                            ? new Date(
                                                item.startDate,
                                              ).toLocaleDateString("en-GB")
                                            : "-"}
                                        </td>
                                        <td
                                          style={{
                                            padding: "14px 12px",
                                            fontSize: "12px",
                                            color: "#374151",
                                            borderBottom: "1px solid #e5e7eb",
                                            borderLeft: "none",
                                            borderRight: "none",
                                            borderTop: "none",
                                            verticalAlign: "top",
                                          }}
                                        >
                                          {item.endDate
                                            ? new Date(
                                                item.endDate,
                                              ).toLocaleDateString("en-GB")
                                            : "-"}
                                        </td>
                                      </>
                                    ) : (
                                      <td
                                        style={{
                                          padding: "14px 12px",
                                          fontSize: "12px",
                                          color: "#374151",
                                          borderBottom: "1px solid #e5e7eb",
                                          borderLeft: "none",
                                          borderRight: "none",
                                          borderTop: "none",
                                          verticalAlign: "top",
                                        }}
                                      >
                                        {item.paymentTerm || "-"}
                                      </td>
                                    )}
                                    <td
                                      style={{
                                        padding: "14px 12px",
                                        fontSize: "12px",
                                        fontWeight: 700,
                                        color: "#374151",
                                        borderBottom: "1px solid #e5e7eb",
                                        borderLeft: "none",
                                        borderRight: "none",
                                        borderTop: "none",
                                        textAlign: "right",
                                        verticalAlign: "top",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {computed.isFoc ? (
                                        <div>
                                          {itemOrig > 0 && (
                                            <span
                                              style={{
                                                textDecoration: "line-through",
                                                color: "#9ca3af",
                                                fontSize: "11px",
                                                fontWeight: 500,
                                                marginRight: "6px",
                                              }}
                                            >
                                              {formatMoney(
                                                itemOrig,
                                                displayCurrency,
                                              )}
                                            </span>
                                          )}
                                          <span
                                            style={{
                                              color: "#059669",
                                              fontWeight: 800,
                                              letterSpacing: "0.5px",
                                            }}
                                          >
                                            FOC
                                          </span>
                                        </div>
                                      ) : (computed.discountAmount || 0) > 0 ? (
                                        <div>
                                          <div
                                            style={{
                                              textDecoration: "line-through",
                                              color: "#9ca3af",
                                              fontSize: "10px",
                                              fontWeight: 500,
                                              lineHeight: 1.2,
                                            }}
                                          >
                                            {formatMoney(
                                              itemOrig,
                                              displayCurrency,
                                            )}
                                          </div>
                                          <div>
                                            {formatMoney(
                                              computed.amount,
                                              displayCurrency,
                                            )}
                                          </div>
                                        </div>
                                      ) : (
                                        formatMoney(
                                          computed.amount,
                                          displayCurrency,
                                        )
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            {(!displayData.items ||
                              displayData.items.filter(
                                (i: InvoiceItem) => i.description,
                              ).length === 0) && (
                                <tr>
                                  <td
                                    colSpan={columns.length}
                                    style={{
                                      padding: "20px 12px",
                                      fontSize: "12px",
                                      color: "#9ca3af",
                                      fontStyle: "italic",
                                      textAlign: "center",
                                      borderBottom: "1px solid #e5e7eb",
                                      borderLeft: "none",
                                      borderRight: "none",
                                      borderTop: "none",
                                    }}
                                  >
                                    No items added
                                  </td>
                                </tr>
                              )}
                          </tbody>
                        </table>

                        {/* Total */}
                        {isHardware ? (
                          <HardwareTotals
                            currency={displayCurrency}
                            exchangeRate={displayData.exchangeRate}
                            charges={displayData.additionalCharges}
                            totals={totals}
                            discountLabel={invoiceDiscountMeta}
                          />
                        ) : displayCurrency === "USD" ? (
                          <div style={{ marginTop: "40px" }}>
                            {invoiceDiscountAmount > 0 && (
                              <>
                                <div
                                  style={{
                                    padding: "10px 0",
                                    borderTop: "1px solid #e5e7eb",
                                    borderBottom: "1px solid #e5e7eb",
                                    display: "flex",
                                    justifyContent: "space-between",
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      color: "#4b5563",
                                      textTransform: "uppercase",
                                    }}
                                  >
                                    SUBTOTAL
                                  </span>
                                  <span
                                    style={{
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      color: "#4b5563",
                                    }}
                                  >
                                    {formatMoney(subtotal, "USD")}
                                  </span>
                                </div>
                                <div
                                  style={{
                                    padding: "10px 0",
                                    borderBottom: "1px solid #e5e7eb",
                                    display: "flex",
                                    justifyContent: "space-between",
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      color: "#dc2626",
                                      textTransform: "uppercase",
                                    }}
                                  >
                                    DISCOUNT
                                    {invoiceDiscountMeta
                                      ? ` (${invoiceDiscountMeta})`
                                      : ""}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      color: "#dc2626",
                                    }}
                                  >
                                    -{formatMoney(invoiceDiscountAmount, "USD")}
                                  </span>
                                </div>
                              </>
                            )}
                            <div
                              style={{
                                padding: "14px 0",
                                borderBottom: "1px solid #e5e7eb",
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "14px",
                                  fontWeight: 900,
                                  color: "#1e293b",
                                  textTransform: "uppercase",
                                }}
                              >
                                TOTAL
                              </span>
                              <span
                                style={{
                                  fontSize: "14px",
                                  fontWeight: 900,
                                  color: "#1e293b",
                                }}
                              >
                                {formatMoney(grandTotal, "USD")}
                              </span>
                            </div>
                            <div
                              style={{
                                padding: "14px 0",
                                borderBottom: "2px solid #1e293b",
                                display: "flex",
                                justifyContent: "space-between",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "14px",
                                  fontWeight: 900,
                                  color: "#1e293b",
                                  textTransform: "uppercase",
                                }}
                              >
                                CURRENCY RATE
                              </span>
                              <span
                                style={{
                                  fontSize: "14px",
                                  fontWeight: 900,
                                  color: "#1e293b",
                                }}
                              >
                                {(
                                  displayData.exchangeRate || 0
                                ).toLocaleString()}{" "}
                                MMK
                              </span>
                            </div>
                            <div
                              style={{
                                padding: "14px 0",
                                borderBottom: "2px solid #1e293b",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "14px",
                                  fontWeight: 900,
                                  color: "#1e293b",
                                  textTransform: "uppercase",
                                }}
                              >
                                {viewMode === "customer"
                                  ? "TOTAL (MMK)"
                                  : invoiceType === "service_fee"
                                    ? "Total Service Fees (MMK)"
                                    : "Total Usage Charges (MMK)"}
                              </span>
                              <span
                                style={{
                                  fontSize: "14px",
                                  fontWeight: 900,
                                  color: "#1e293b",
                                }}
                              >
                                {Math.round(
                                  grandTotal * (displayData.exchangeRate || 0),
                                ).toLocaleString()}{" "}
                                MMK
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div style={{ marginTop: "40px" }}>
                            {invoiceDiscountAmount > 0 && (
                              <>
                                <div
                                  style={{
                                    padding: "10px 0",
                                    borderTop: "1px solid #e5e7eb",
                                    borderBottom: "1px solid #e5e7eb",
                                    display: "flex",
                                    justifyContent: "space-between",
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      color: "#4b5563",
                                      textTransform: "uppercase",
                                    }}
                                  >
                                    SUBTOTAL
                                  </span>
                                  <span
                                    style={{
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      color: "#4b5563",
                                    }}
                                  >
                                    {formatMoney(subtotal, "MMK")}
                                  </span>
                                </div>
                                <div
                                  style={{
                                    padding: "10px 0",
                                    borderBottom: "1px solid #e5e7eb",
                                    display: "flex",
                                    justifyContent: "space-between",
                                  }}
                                >
                                  <span
                                    style={{
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      color: "#dc2626",
                                      textTransform: "uppercase",
                                    }}
                                  >
                                    DISCOUNT
                                    {invoiceDiscountMeta
                                      ? ` (${invoiceDiscountMeta})`
                                      : ""}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: "12px",
                                      fontWeight: 700,
                                      color: "#dc2626",
                                    }}
                                  >
                                    -{formatMoney(invoiceDiscountAmount, "MMK")}
                                  </span>
                                </div>
                              </>
                            )}
                            <div
                              style={{
                                padding: "14px 0",
                                borderTop: "2px solid #1e293b",
                                borderBottom: "2px solid #1e293b",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                              }}
                            >
                              <span
                                style={{
                                  fontSize: "14px",
                                  fontWeight: 900,
                                  color: "#1e293b",
                                  textTransform: "uppercase",
                                }}
                              >
                                {viewMode === "customer"
                                  ? "TOTAL (MMK)"
                                  : invoiceType === "service_fee"
                                    ? "Total Service Fees (MMK)"
                                    : "Total Usage Charges (MMK)"}
                              </span>
                              <span
                                style={{
                                  fontSize: "14px",
                                  fontWeight: 900,
                                  color: "#1e293b",
                                }}
                              >
                                {grandTotal.toLocaleString()} MMK
                              </span>
                            </div>
                          </div>
                        )}

                        <div data-pdf-block style={{ marginTop: "auto", paddingTop: "24px" }}>
                          {/* Payment Methods + PAID Seal */}
                          <div
                            style={{
                              marginTop: "auto",
                              marginLeft: "-40px",
                              marginRight: "-40px",
                              padding: "16px 40px 20px",
                              backgroundColor: "#f8fafc",
                              borderTop: "1px solid #e2e8f0",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "flex-end",
                            }}
                          >
                            <div style={{ flex: 1 }}>
                              <p
                                style={{
                                  fontSize: "12px",
                                  color: "#6b7280",
                                  fontWeight: 600,
                                  margin: "0 0 10px",
                                }}
                              >
                                Payment Method
                              </p>
                              {viewMode === "customer" ? (
                                (() => {
                                  const channel =
                                    invoice?.paymentDetails?.channel ||
                                    "KBZPay (Kpay)";
                                  const channelMap: Record<
                                    string,
                                    {
                                      label: string;
                                      accNumber: string;
                                      accName: string;
                                    }
                                  > = {
                                    "KBZPay (Kpay)": {
                                      label: "K PAY",
                                      accNumber: "09951207795",
                                      accName: "Thant Sin Oo",
                                    },
                                    WavePay: {
                                      label: "WAVE PAY",
                                      accNumber: "09951207795",
                                      accName: "Thant Sin Oo",
                                    },
                                    AYAPay: {
                                      label: "AYA PAY",
                                      accNumber: "09951207795",
                                      accName: "Thant Sin Oo",
                                    },
                                    "KBZ Bank Transfer": {
                                      label: "KBZ BANK",
                                      accNumber: "25650126200260401",
                                      accName: "Thant Sin Oo",
                                    },
                                    "AYA Bank Transfer": {
                                      label: "AYA BANK",
                                      accNumber: "40034035740",
                                      accName: "Thant Sin Oo",
                                    },
                                    Cash: {
                                      label: "CASH",
                                      accNumber: "Hand-to-Hand / Cash Payment",
                                      accName: "Received by Cashier",
                                    },
                                  };
                                  const info =
                                    channelMap[channel] ||
                                    channelMap["KBZPay (Kpay)"];
                                  return (
                                    <div
                                      style={{
                                        fontSize: "11px",
                                        color: "#374151",
                                      }}
                                    >
                                      <h4
                                        style={{
                                          fontSize: "13px",
                                          fontWeight: 900,
                                          color: "#1e293b",
                                          margin: "0 0 3px",
                                          textTransform: "uppercase",
                                        }}
                                      >
                                        {info.label}
                                      </h4>
                                      {channel !== "Cash" && (
                                        <>
                                          <p
                                            style={{ margin: "0", fontSize: "11px" }}
                                          >
                                            AccNumber - {info.accNumber}
                                          </p>
                                          <p
                                            style={{ margin: "0", fontSize: "11px" }}
                                          >
                                            AccName - {info.accName}
                                          </p>
                                        </>
                                      )}
                                    </div>
                                  );
                                })()
                              ) : (
                                <div
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    gap: "40px",
                                    fontSize: "11px",
                                    color: "#374151",
                                  }}
                                >
                                  <div>
                                    <h4
                                      style={{
                                        fontSize: "15px",
                                        fontWeight: 900,
                                        color: "#1e293b",
                                        margin: "0 0 3px",
                                        textTransform: "uppercase",
                                      }}
                                    >
                                      AYA BANK
                                    </h4>
                                    <p style={{ margin: "0", fontSize: "13px" }}>
                                      AccNumber - 40034035740
                                    </p>
                                    <p style={{ margin: "0", fontSize: "13px" }}>
                                      Name - Thant Sin Oo
                                    </p>
                                  </div>
                                  <div>
                                    <h4
                                      style={{
                                        fontSize: "15px",
                                        fontWeight: 900,
                                        color: "#1e293b",
                                        margin: "0 0 3px",
                                        textTransform: "uppercase",
                                      }}
                                    >
                                      KBZ BANK
                                    </h4>
                                    <p style={{ margin: "0", fontSize: "13px" }}>
                                      Acc Number - 25650126200260401
                                    </p>
                                    <p style={{ margin: "0", fontSize: "13px" }}>
                                      Name - Thant Sin Oo
                                    </p>
                                  </div>
                                  <div>
                                    <h4
                                      style={{
                                        fontSize: "15px",
                                        fontWeight: 900,
                                        color: "#1e293b",
                                        margin: "0 0 3px",
                                        textTransform: "uppercase",
                                      }}
                                    >
                                      KPAY / AYA PAY
                                    </h4>
                                    <p style={{ margin: "0", fontSize: "13px" }}>
                                      Acc Number - 09 951207795
                                    </p>
                                    <p style={{ margin: "0", fontSize: "13px" }}>
                                      Name - Thant Sin Oo
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* PAID Seal beside payment method */}
                            {viewMode === "customer" &&
                              invoice?.paymentStatus === "Received" && (
                                <PaidSeal />
                              )}
                          </div>

                          {/* Footer Banner */}
                          <div
                            style={{
                              marginLeft: "-40px",
                              marginRight: "-40px",
                              marginBottom: "0",
                              backgroundColor: "#007FFF",
                              padding: "18px 40px",
                              textAlign: "center",
                            }}
                          >
                            <p
                              style={{
                                fontSize: "16px",
                                fontWeight: 900,
                                color: "#ffffff",
                                margin: 0,
                                letterSpacing: "2px",
                                textTransform: "uppercase",
                              }}
                            >
                              WE VALUE YOUR PARTNERSHIP
                            </p>
                          </div>

                          {/* Contact Bar */}
                          <div
                            style={{
                              marginLeft: "-40px",
                              marginRight: "-40px",
                              backgroundColor: "#f8fafc",
                              padding: "12px 40px",
                              display: "flex",
                              justifyContent: "center",
                              alignItems: "center",
                              gap: "24px",
                              fontSize: "10px",
                              color: "#6b7280",
                              borderTop: "1px solid #e2e8f0",
                            }}
                          >
                            <span
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              ✉ info@otastechsolutions.com
                            </span>
                            <span
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "4px",
                              }}
                            >
                              🌐 www.otastechsolutions.com
                            </span>
                            <span>
                              Contact us : 09-951207795 | 09-970577147
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Payment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-indigo-50 px-6 py-4 border-b border-indigo-200">
              <h3 className="text-lg font-bold text-indigo-700">
                Confirm Customer Payment
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Record the receipt for {invoice?.invoiceNumber}
              </p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Payment Channel
                </label>
                <select
                  className="block w-full border border-slate-300 rounded-xl p-3 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-slate-50 font-medium"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="KBZPay (Kpay)">KBZPay (Kpay)</option>
                  <option value="WavePay">WavePay</option>
                  <option value="AYAPay">AYAPay</option>
                  <option value="KBZ Bank Transfer">KBZ Bank Transfer</option>
                  <option value="AYA Bank Transfer">AYA Bank Transfer</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Amount (MMK)
                </label>
                <input
                  type="number"
                  min="0"
                  className="block w-full border border-slate-300 rounded-xl p-3 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-slate-50 font-medium"
                  value={paymentAmount}
                  onChange={(e) =>
                    setPaymentAmount(parseFloat(e.target.value) || 0)
                  }
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Sender Name
                </label>
                <input
                  type="text"
                  className="block w-full border border-slate-300 rounded-xl p-3 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-slate-50 font-medium"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder={invoice?.companyName || ""}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Date
                </label>
                <input
                  type="date"
                  className="block w-full border border-slate-300 rounded-xl p-3 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-slate-50 font-medium"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Additional Note
                </label>
                <textarea
                  className="block w-full border border-slate-300 rounded-xl p-3 focus:ring-indigo-500 focus:border-indigo-500 text-sm bg-slate-50"
                  rows={2}
                  placeholder="Optional note..."
                  value={additionalNote}
                  onChange={(e) => setAdditionalNote(e.target.value)}
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => {
                    setIsModalOpen(false);
                    setAdditionalNote("");
                  }}
                  className="flex-1 py-3 px-4 border border-slate-200 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50 transition-all"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmPayment}
                  className="flex-1 py-3 px-4 bg-indigo-600 text-white rounded-xl text-sm font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-600/20 transition-all"
                >
                  Confirm Payment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-2">
                Delete Invoice
              </h3>
              <p className="text-gray-500 mb-6">
                Are you sure you want to delete this invoice? This action cannot
                be undone.
              </p>
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 font-semibold hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700 transition-colors flex items-center"
                >
                  <Trash2 size={14} className="mr-1" /> Yes, Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InvoiceDetail;
