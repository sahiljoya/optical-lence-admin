import { usePriceLists } from "@/hooks/usePriceLists";
import { DateInput } from "@/components/common/DateInput";
import { useState, useEffect } from "react";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { CustomerDashboard } from "./overview/CustomerDashboard";
import { CustomerOverview, AddPayment } from "./overview/CustomerOverview";
import { CustomerPanel, customerSees } from "./panel/CustomerPanel";
import { currentUser, canOpenCustomerDashboard } from "@/lib/roles";
import { useParams, Link, useSearch } from "@tanstack/react-router";
import { 
  ArrowLeft, Edit, ShieldCheck, MonitorSmartphone, 
  ShoppingCart, Package, Plus, Loader2, CreditCard,
  TrendingUp, MapPin, Phone, Mail, Building, Clock, X, Power, PowerOff, ArrowRightLeft,
  User, Eye, FileText, Image as ImageIcon, ShieldAlert, CheckCircle2,
  Tag, AlertTriangle, Trash2, Smartphone, Globe, MessageSquare, XCircle, History
} from "lucide-react";
import { customerService } from "@/services/customerService";
import { NegotiatedPriceForm } from "@/components/customers/NegotiatedPriceForm";
import { userService } from "@/services/userService";
import { StatusPill } from "@/components/common/StatusPill";
import { notify } from "@/lib/notify";
import { PAYMENT_GRADES, PRICE_GRADES, priceGradeLabel } from "@/lib/terms";
import { AllowedGradesPicker, allowedGradesText } from "@/components/customers/AllowedGradesPicker";
import { hasPermission } from "@/lib/permissions";
import { getItem } from "@/services/storage";
import { useConfirm } from "@/hooks/useConfirm";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area
} from "recharts";
import "@/styles/veriwide.css";
import { formatPower as formatPowerText } from "@/lib/power";
import { CallWindow } from "@/components/customers/CallWindow";
import { ShopDevices } from "./ShopDevices";

const ACCOUNT_STATUS_STYLES = {
  Hold: "bg-rose-50 text-rose-700 border-rose-200",
  Short: "bg-amber-50 text-amber-700 border-amber-200",
  Cash: "bg-blue-50 text-blue-700 border-blue-200",
  Credit: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Review: "bg-purple-50 text-purple-700 border-purple-200",
};

const REQUEST_STATUS_STYLES = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING_OWNER: "bg-blue-50 text-blue-700 border-blue-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

export function CustomerDetails() {
  const { id } = useParams({ strict: false });
  const adminUser = getItem("admin_user");
  const userRole = adminUser?.role?.name?.toLowerCase() || "";
  const isOwner = userRole === "admin";
  // Customer care never sees money (manual section 4).
  const seesMoney = hasPermission("VIEW_PRICES");
  const isAccounts = userRole === "accounts";
  // Manual 4.1: only owners, Sales reviewers, salespeople and account managers open this page;
  // anyone else gets the shop's details panel (opened at once, as a click in the simulator does).
  const canDash = canOpenCustomerDashboard();

  const [data, setData] = useState(null);
  // The shop's business's main price lists (manual 20), for the Price grade box.
  const gradeOpts = usePriceLists(data?.customer?.entity || data?.entity);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  // Sub-Customer state (no password needed - OTP login)
  const [showSubModal, setShowSubModal] = useState(false);
  const [subForm, setSubForm] = useState({ 
    id: null, 
    name: "", 
    phone: "", 
    email: "", 
    allow_cart: true, 
    allow_order: false, 
    show_quantity: true, 
    allow_multi_device: false,
    parent_customer_id: "" 
  });
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferData, setTransferData] = useState({ subId: null, newParentId: "" });
  const [subDeviceModalSub, setSubDeviceModalSub] = useState(null);

  // Credit Limit Request & Account Status modals
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [limitForm, setLimitForm] = useState({ amount: "", reason: "", type: "INCREASE" });
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState("Credit");
  const [showGstModal, setShowGstModal] = useState(false);
  const [newGstRate, setNewGstRate] = useState("");

  // CRM Notes (visit/call log)
  const [notes, setNotes] = useState([]);
  const [overviewKey, setOverviewKey] = useState(0); // bump to reload the overview
  const [calling, setCalling] = useState(false); // the call window (manual 13)
  const [callInitial, setCallInitial] = useState(null); // "callback" = New follow-up (manual 10.9)
  const openCall = (initial = null) => { setCallInitial(initial); setCalling(true); };
  const [notesKey, setNotesKey] = useState(0); // bump to reload the case notes
  // The detail panel (manual 11): which tab is open (null = closed).
  // ?panel=ledger opens it on that tab (the Ledger button in Sales Intelligence lists, manual 6.7).
  const openWith = useSearch({ strict: false })?.panel;
  const [panelTab, setPanelTab] = useState(typeof openWith === "string" && openWith ? openWith : null);
  const [showPanelPayment, setShowPanelPayment] = useState(false);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteForm, setNoteForm] = useState({ type: "Call", note: "", next_call_date: "" });

  // Edit Profile Modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    company_name: "",
    email: "",
    whatsapp_number: "",
    landline_number: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    gst_no: "",
    pan_number: "",
    adhar_number: "",
    pricing_tier: "stock_a",
    credit_limit: 0,
    payment_term: "cash",
    allowed_stock_grades: [],
    payment_grade: "Good",
    assigned_salesperson: "",
    preferred_courier: "",
    courier_mode: "Surface",
    premises: "",
    blank_cheque: false,
    monthly_target: 0
  });
  const [salespeopleList, setSalespeopleList] = useState([]);

  // Negotiated Pricing Section state (Floor-protected)
  const [negotiatedPrices, setNegotiatedPrices] = useState([]);

  // Credit Limit Request History state
  const [limitRequests, setLimitRequests] = useState([]);
  const [showApproveLimitModal, setShowApproveLimitModal] = useState(false);
  const [selectedLimitRequest, setSelectedLimitRequest] = useState(null);
  const [approveLimitAmount, setApproveLimitAmount] = useState("");
  const [approveLimitRemarks, setApproveLimitRemarks] = useState("");

  // Discount Request History state
  const [discountRequests, setDiscountRequests] = useState([]);

  // Charts & orders
  const [cartItems, setCartItems] = useState([]);

  const { confirm, confirmDialog } = useConfirm();

  // silent: reload after an action without the full-page loader (the panel stays open).
  const fetchData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [res, subRes, negRes, usersRes, limitReqRes, discountReqRes, cartRes] = await Promise.all([
        customerService.getCustomerById(id),
        customerService.getSubCustomers(id),
        customerService.getCustomerNegotiatedPrices(id).catch(() => ({ data: [] })),
        userService.getEmployees({ limit: 100 }).catch(() => ({ data: { list: [] } })),
        customerService.getCustomerLimitRequests(id).catch(() => ({ data: [] })),
        customerService.getCustomerDiscountRequests(id).catch(() => ({ data: [] })),
        customerService.getCart(id).catch(() => ({ data: [] })),
      ]);

      const custData = res.data;
      setData({
        ...custData,
        id: custData._id,
        sub_customers: (subRes.data || []).map(s => ({ ...s, id: s._id })),
      });

      setNegotiatedPrices(negRes.data || []);
      setSalespeopleList(usersRes.data?.list || usersRes.data || []);
      setLimitRequests(limitReqRes.data || []);
      setDiscountRequests(discountReqRes.data || []);

      // Order charts and recent orders come from the overview (manual section 10).
      setCartItems(cartRes.data || []);
    } catch (err) {
      console.error(err);
      notify.error("Customer not found or error loading data.");
    } finally {
      setLoading(false);
    }
  };

  // Logins: add, change and remove are owner rights (manual 11).
  const isOwnerUser = currentUser()?.role?.name === "admin";
  const lastSeen = (sub) => {
    const t = Math.max(0, ...(sub.logged_in_devices || []).map((d) => new Date(d.last_active || d.logged_in_at || 0).getTime()));
    if (!t) return "never";
    const days = Math.floor((Date.now() - t) / 86400000);
    return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  };

  // After any change: the account data and the overview, without closing the panel.
  const reloadAll = async () => {
    await fetchData(true);
    setOverviewKey((k) => k + 1);
  };

  // Mark / unmark as a distributor (Owner or Accounts, manual 11).
  const handleToggleDistributor = async () => {
    const on = !data.is_distributor;
    if (!(await confirm(on ? "This shop can then have retailers under it (one level, same business)." : "It will no longer be a distributor.", { title: on ? "Mark as a distributor?" : "Unmark as a distributor?", acceptLabel: on ? "Mark" : "Unmark" }))) return;
    try {
      const r = await customerService.setDistributor(data._id, on);
      notify.success(r.message || "Saved.");
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Could not save.");
    }
  };

  // Transfer a staff login: the target shop is picked with the shop picker (approved, active,
  // not under a distributor; 10 at a time, searched on the server).
  const [transferShop, setTransferShop] = useState(null);

  useEffect(() => {
    fetchData();
    fetchNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Freeze / Unfreeze Handler
  const handleFreezeToggle = async () => {
    const willFreeze = data.is_active;
    const ok = await confirm(
      willFreeze
        ? `Are you sure you want to FREEZE ${data.company_name || data.name}? The customer will immediately be blocked from logging in or placing orders.`
        : `Are you sure you want to UNFREEZE ${data.company_name || data.name}? The customer will regain full login and ordering access.`,
      {
        title: willFreeze ? "Freeze Customer Account" : "Unfreeze Customer Account",
        acceptLabel: willFreeze ? "Freeze Account" : "Unfreeze Account",
        danger: willFreeze,
      }
    );
    if (!ok) return;

    setActionLoading("freeze");
    try {
      const res = await customerService.toggleCustomerStatus(data._id, !willFreeze);
      if (res.error === false) {
        notify.success(willFreeze ? "Customer account frozen successfully." : "Customer account unfrozen successfully.");
        await reloadAll();
      } else {
        notify.error(res.message || "Failed to update customer status.");
      }
    } catch (err) {
      notify.error("Error toggling account status.");
    } finally {
      setActionLoading(null);
    }
  };

  // Reset App / Web Device Lock
  const handleResetDevice = async (platform) => {
    const label = platform === "web" ? "Web Browser" : platform === "app" ? "Mobile App" : "All Devices";
    const ok = await confirm(`Are you sure you want to reset the ${label} login device lock for this account?`, {
      title: "Reset Device Lock",
      acceptLabel: "Reset Device",
    });
    if (!ok) return;
    setActionLoading(`device-${platform || "all"}`);
    try {
      await customerService.resetDevice(id, platform);
      notify.success(`${label} device lock reset successfully. Customer can now log in from a new device.`);
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to reset device lock.");
    } finally {
      setActionLoading(null);
    }
  };

  // Toggle Multi-Device Permission
  const handleToggleMultiDevice = async (enable) => {
    const ok = await confirm(
      enable
        ? "Enable Multi-Device login for this customer? Retailer will be permitted to log in from multiple smartphones and web browsers simultaneously."
        : "Disable Multi-Device login? The customer account will revert to strict 1-mobile and 1-web lock.",
      {
        title: `${enable ? "Enable" : "Disable"} Multi-Device Login`,
        acceptLabel: enable ? "Enable Multi-Device" : "Disable Multi-Device",
      }
    );
    if (!ok) return;

    setActionLoading("toggle-multi-device");
    try {
      await customerService.toggleMultiDevice(id, enable);
      notify.success(`Multi-device login ${enable ? "enabled" : "disabled"} successfully.`);
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to update multi-device setting.");
    } finally {
      setActionLoading(null);
    }
  };

  // Revoke / Remove a specific device from active devices
  const handleRemoveDevice = async (deviceId, deviceName) => {
    const ok = await confirm(`Revoke access and log out device "${deviceName || deviceId}"?`, {
      title: "Revoke Device Access",
      acceptLabel: "Revoke Device",
    });
    if (!ok) return;

    setActionLoading(`device-remove-${deviceId}`);
    try {
      await customerService.resetDevice(id, null, deviceId);
      notify.success("Device revoked successfully.");
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to revoke device.");
    } finally {
      setActionLoading(null);
    }
  };

  // Reset Sub-Customer App / Web Device Lock or Revoke Specific Device
  const handleResetSubDevice = async (subId, platform, deviceId = null) => {
    const label = deviceId
      ? `Device (${deviceId})`
      : platform === "web"
      ? "Web Browser"
      : platform === "app"
      ? "Mobile App"
      : "All Devices";
    const ok = await confirm(
      `Are you sure you want to reset/revoke access for this staff member's ${label}?`,
      {
        title: "Reset Staff Device",
        acceptLabel: "Confirm Reset",
      }
    );
    if (!ok) return;

    setActionLoading(`sub-device-${deviceId || platform || "all"}`);
    try {
      await customerService.resetDevice(subId, platform, deviceId);
      notify.success(`${label} reset successfully! Staff can now log in on a new device.`);

      // Update local modal state immediately
      setSubDeviceModalSub((prev) => {
        if (!prev) return null;
        if (deviceId) {
          return {
            ...prev,
            logged_in_devices: (prev.logged_in_devices || []).filter((d) => d.device_id !== deviceId),
            device_id: prev.device_id === deviceId ? "" : prev.device_id,
            device_name: prev.device_id === deviceId ? "" : prev.device_name,
            web_device_id: prev.web_device_id === deviceId ? "" : prev.web_device_id,
            web_device_name: prev.web_device_id === deviceId ? "" : prev.web_device_name,
          };
        }
        if (platform === "web") {
          return {
            ...prev,
            web_device_id: "",
            web_device_name: "",
            logged_in_devices: (prev.logged_in_devices || []).filter((d) => d.platform !== "web"),
          };
        }
        if (platform === "app") {
          return {
            ...prev,
            device_id: "",
            device_name: "",
            logged_in_devices: (prev.logged_in_devices || []).filter((d) => d.platform !== "app"),
          };
        }
        return {
          ...prev,
          device_id: "",
          device_name: "",
          web_device_id: "",
          web_device_name: "",
          logged_in_devices: [],
        };
      });

      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to reset device lock.");
    } finally {
      setActionLoading(null);
    }
  };

  // Toggle Multi-Device Permission for Sub-Customer / Staff
  const handleToggleSubMultiDevice = async (subId, enable) => {
    const ok = await confirm(
      enable
        ? "Enable Multi-Device login for this staff account? Staff member will be permitted to log in from multiple smartphones and web browsers simultaneously."
        : "Disable Multi-Device login? The staff account will revert to strict 1-device lock and all active sessions will be logged out immediately.",
      {
        title: `${enable ? "Enable" : "Disable"} Multi-Device Login`,
        acceptLabel: enable ? "Enable Multi-Device" : "Disable Multi-Device",
      }
    );
    if (!ok) return;

    setActionLoading("sub-toggle-multi-device");
    try {
      await customerService.toggleMultiDevice(subId, enable);
      notify.success(`Multi-device login ${enable ? "enabled" : "disabled"} successfully.`);

      setSubDeviceModalSub((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          allow_multi_device: enable,
          subcustomer_permissions: {
            ...(prev.subcustomer_permissions || {}),
            allow_multi_device: enable,
          },
          ...(enable ? {} : { logged_in_devices: [], device_id: "", device_name: "", web_device_id: "", web_device_name: "" }),
        };
      });

      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to update multi-device setting.");
    } finally {
      setActionLoading(null);
    }
  };

  // Open Edit Profile Modal
  const handleOpenEditModal = () => {
    setEditForm({
      name: data.name || "",
      company_name: data.company_name || "",
      email: data.email || "",
      whatsapp_number: data.whatsapp_number || "",
      landline_number: data.landline_number || "",
      address: data.address || "",
      city: data.city || "",
      state: data.state || "",
      pincode: data.pincode || "",
      gst_no: data.gst_no || "",
      pan_number: data.pan_number || "",
      adhar_number: data.adhar_number || "",
      pricing_tier: data.pricing_tier || "stock_a",
      credit_limit: data.credit_limit || 0,
      payment_term: data.payment_term || "cash",
      allowed_stock_grades: data.allowed_stock_grades || [],
      payment_grade: data.payment_grade || "Good",
      assigned_salesperson: data.assigned_salesperson?._id || data.assigned_salesperson || "",
      preferred_courier: data.preferred_courier || "",
      courier_mode: data.courier_mode || "Surface",
      premises: data.premises || "",
      blank_cheque: !!data.blank_cheque,
      monthly_target: data.monthly_target || 0
    });
    setShowEditModal(true);
  };

  // Save Edit Profile
  const handleSaveEditProfile = async (e) => {
    e.preventDefault();
    setActionLoading("edit-profile");
    try {
      const payload = {
        ...editForm,
        landline_number: editForm.landline_number ? Number(editForm.landline_number) : null,
        credit_limit: Number(editForm.credit_limit) || 0,
        monthly_target: Number(editForm.monthly_target) || 0,
        assigned_salesperson: editForm.assigned_salesperson || null
      };
      // Status changes only through Change status, with a reason (manual 11).
      delete payload.account_status;
      const res = await customerService.updateCustomerProfile(data._id, payload);
      if (res.error === false) {
        notify.success("Customer profile updated successfully!");
        setShowEditModal(false);
        await reloadAll();
      } else {
        notify.error(res.message || "Failed to update profile.");
      }
    } catch (err) {
      notify.error(err.message || "Server error updating profile.");
    } finally {
      setActionLoading(null);
    }
  };

  // Sub-Customer Management (OTP Only - No Password)
  const handleAddSub = async (e) => {
    e.preventDefault();
    setActionLoading("sub");
    try {
      const permissions = {
        allow_cart: subForm.allow_cart,
        allow_order: subForm.allow_order,
        show_quantity: subForm.show_quantity,
        allow_multi_device: subForm.allow_multi_device || false,
      };
      if (subForm.id) {
        // Edit mode
        await customerService.updateSubCustomer(subForm.id, {
          name: subForm.name,
          phone: subForm.phone,
        });
        await customerService.updateSubCustomerPermissions(subForm.id, permissions);
        notify.success("Staff account updated successfully!");
      } else {
        // Create mode (OTP-based, no password)
        await customerService.createSubCustomer(id, {
          name: subForm.name,
          phone: subForm.phone,
          ...permissions,
        });
        notify.success("Staff member added successfully!");
      }
      setShowSubModal(false);
      setSubForm({ id: null, name: "", phone: "", email: "", allow_cart: true, allow_order: false, show_quantity: true, allow_multi_device: false, parent_customer_id: "" });
      await reloadAll();
    } catch (err) {
      console.error(err);
      notify.error(err.message || "Error saving staff account.");
    } finally {
      setActionLoading(null);
    }
  };

  const openEditSubModal = (sub) => {
    setSubForm({
      id: sub.id,
      name: sub.name,
      phone: sub.phone,
      email: sub.email || "",
      allow_cart: sub.subcustomer_permissions?.allow_cart ?? true,
      allow_order: sub.subcustomer_permissions?.allow_order ?? false,
      show_quantity: sub.subcustomer_permissions?.show_quantity ?? true,
      allow_multi_device: sub.subcustomer_permissions?.allow_multi_device ?? false,
      parent_customer_id: id
    });
    setShowSubModal(true);
  };

  const handleToggleSubStatus = async (sub) => {
    const ok = await confirm(`Are you sure you want to ${sub.is_active ? "deactivate" : "activate"} this staff account?`, {
      title: "Change Staff Status",
      acceptLabel: "Confirm",
    });
    if (!ok) return;
    try {
      await customerService.updateSubCustomer(sub.id, { is_active: !sub.is_active });
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to update staff status.");
    }
  };

  const handleTransferSub = async (e) => {
    e.preventDefault();
    if (!transferData.newParentId) return notify.error("Please select a target shop.");
    const ok = await confirm("Are you sure you want to transfer this staff member to the selected shop?", {
      title: "Confirm Staff Transfer",
      acceptLabel: "Transfer",
    });
    if (!ok) return;

    setActionLoading("transfer");
    try {
      await customerService.updateSubCustomer(transferData.subId, { parent_customer_id: transferData.newParentId });
      notify.success("Staff member transferred successfully!");
      setShowTransferModal(false);
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to transfer staff.");
    } finally {
      setActionLoading(null);
    }
  };

  // Limit & Status Handlers
  const handleOpenLimitModal = () => {
    setLimitForm({ amount: "", reason: "", type: "INCREASE" });
    setShowLimitModal(true);
  };

  const handleRequestLimit = async (e) => {
    e.preventDefault();
    setActionLoading("limit");
    try {
      await customerService.requestLimitIncrease(id, Number(limitForm.amount), limitForm.reason, limitForm.type);
      notify.success(`Limit ${limitForm.type === "DECREASE" ? "decrease" : "increase"} request sent for approval.`);
      await reloadAll();
      setShowLimitModal(false);
    } catch (err) {
      notify.error(err.message || "Failed to request limit increase.");
    } finally {
      setActionLoading(null);
    }
  };

  const [statusReason, setStatusReason] = useState("");
  const handleOpenStatusModal = (preset) => {
    setNewStatus(typeof preset === "string" ? preset : data.account_status || "Credit");
    setStatusReason("");
    setShowStatusModal(true);
  };

  const handleChangeStatus = async (e) => {
    e.preventDefault();
    setActionLoading("status");
    try {
      if (statusReason.trim().length < 3) { notify.warning("Write why the status is changing."); setActionLoading(null); return; }
      await customerService.updateAccountStatus(id, newStatus, statusReason.trim());
      notify.success(`Account status updated to ${newStatus}.`);
      setShowStatusModal(false);
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to update account status.");
    } finally {
      setActionLoading(null);
    }
  };

  const handleOpenGstModal = () => {
    setNewGstRate(data.negotiated_gst_rate ?? "");
    setShowGstModal(true);
  };

  const handleChangeGstRate = async (e) => {
    e.preventDefault();
    if (newGstRate === "" || Number(newGstRate) < 0) return notify.warning("Enter a valid GST rate.");
    setActionLoading("gst-rate");
    try {
      await customerService.updateCustomerGstRate(id, Number(newGstRate));
      notify.success(`Negotiated GST rate updated to ${newGstRate}%.`);
      setShowGstModal(false);
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to update GST rate.");
    } finally {
      setActionLoading(null);
    }
  };

  const fetchNotes = async () => {
    setLoadingNotes(true);
    try {
      const res = await customerService.getCustomerNotes(id);
      setNotes(res.data || []);
    } catch (err) {
      console.error(err);
      setNotes([]);
    } finally {
      setLoadingNotes(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteForm.note.trim()) return notify.warning("Please enter a note.");
    setActionLoading("note");
    try {
      await customerService.createCustomerNote(id, {
        type: noteForm.type,
        note: noteForm.note,
        next_call_date: noteForm.next_call_date || null
      });
      notify.success("Note added.");
      setShowNoteModal(false);
      setNoteForm({ type: "Call", note: "", next_call_date: "" });
      await fetchNotes();
      setOverviewKey((k) => k + 1);
    } catch (err) {
      notify.error(err.message || "Failed to add note.");
    } finally {
      setActionLoading(null);
    }
  };

  // Negotiated prices: setting / requesting is in <NegotiatedPriceForm />.
  const handleDeleteNegotiatedPrice = async (productId) => {
    const ok = await confirm("Remove this special negotiated price? The customer will revert to their standard category tier price.", {
      title: "Remove Special Price",
      acceptLabel: "Remove",
      danger: true,
    });
    if (!ok) return;

    try {
      const res = await customerService.deleteNegotiatedPrice(id, productId);
      if (res.error === false) {
        notify.success("Special price removed. Customer reverted to standard tier price.");
        const negRes = await customerService.getCustomerNegotiatedPrices(id);
        setNegotiatedPrices(negRes.data || []);
      } else {
        notify.error(res.message || "Failed to remove price.");
      }
    } catch (err) {
      notify.error("Error removing special price.");
    }
  };

  // Credit Limit Request History Handlers
  const handleOpenApproveLimitModal = (req) => {
    setSelectedLimitRequest(req);
    setApproveLimitAmount(req.requested_amount.toString());
    setApproveLimitRemarks("");
    setShowApproveLimitModal(true);
  };

  const handleApproveLimitRequest = async (e) => {
    e.preventDefault();
    const amount = parseFloat(approveLimitAmount);
    if (!amount || amount <= 0) return notify.warning("Enter a valid amount");

    setActionLoading("approve-limit");
    try {
      await customerService.actionLimitIncrease({
        requestId: selectedLimitRequest._id,
        action: "APPROVED",
        approvedAmount: amount,
        remarks: approveLimitRemarks
      });
      notify.success("Credit limit request approved.");
      setShowApproveLimitModal(false);
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to approve limit request.");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectLimitRequest = async (req) => {
    const ok = await confirm("Are you sure you want to reject this credit limit request?", {
      title: "Reject Limit Request",
      acceptLabel: "Reject",
      danger: true,
    });
    if (!ok) return;
    try {
      await customerService.actionLimitIncrease({ requestId: req._id, action: "REJECTED" });
      notify.success("Credit limit request rejected.");
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to reject limit request.");
    }
  };

  // Discount Request History Handlers
  const handleApproveDiscountRequest = async (req) => {
    const ok = await confirm(`Approve the special discount request of ₹${req.requested_price}?`, {
      title: "Approve Discount Request",
      acceptLabel: "Approve",
    });
    if (!ok) return;
    try {
      const res = await customerService.actionDiscountRequest({ requestId: req._id, action: "APPROVE" });
      if (res.error === false) {
        notify.success("Discount request approved. Special negotiated price is now active.");
        await reloadAll();
      } else {
        notify.error(res.message || "Failed to approve discount request.");
      }
    } catch (err) {
      notify.error(err.message || "Failed to approve discount request.");
    }
  };

  const handleRejectDiscountRequest = async (req) => {
    const ok = await confirm("Are you sure you want to reject this discount request?", {
      title: "Reject Discount Request",
      acceptLabel: "Reject",
      danger: true,
    });
    if (!ok) return;
    try {
      await customerService.actionDiscountRequest({ requestId: req._id, action: "REJECT" });
      notify.success("Discount request rejected.");
      await reloadAll();
    } catch (err) {
      notify.error(err.message || "Failed to reject discount request.");
    }
  };

  // Not allowed on the page: open the details panel once, as soon as the shop is loaded.
  const [panelOpenedOnce, setPanelOpenedOnce] = useState(false);
  useEffect(() => {
    if (!canDash && data && !panelOpenedOnce) { setPanelOpenedOnce(true); setPanelTab("overview"); }
  }, [canDash, data, panelOpenedOnce]);

  if (loading || !data) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-muted-foreground">
        <Loader2 size={32} className="animate-spin mb-3 text-primary" />
        <p className="text-sm">Loading customer details...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Manual section 10: the Customer Intelligence Dashboard (six tabs); Customer Details holds
          the detailed page (10.1–10.6). */}
      {canDash ? (
        <CustomerDashboard
          c={data}
          onReload={reloadAll}
          onOpenPanel={setPanelTab}
          onCall={openCall}
          reloadKey={overviewKey}
          details={
            <CustomerOverview
              id={id}
              reloadKey={overviewKey}
              onCall={() => openCall(null)}
              onEdit={() => setPanelTab("overview")}
              onPrices={() => setPanelTab("prices")}
              onOpenPanel={setPanelTab}
              onNotesChanged={fetchNotes}
            />
          }
        />
      ) : (<>
      <div className="text-[12px] text-slate-400 -mb-2"><Link to="/customers" className="hover:text-blue-600">Customers</Link> › {data.company_name || data.name}</div>
        <div className="bg-white rounded-xl border border-border shadow-sm p-8 text-center">
          <h1 className="text-lg font-bold text-slate-900">Customer Intelligence Dashboard</h1>
          <p className="mt-3 text-[14px] font-semibold text-slate-700">Only owners, reviewers, salespeople and account managers open the Customer Intelligence Dashboard</p>
          <p className="mt-1 text-[13px] text-slate-500">You can still open the shop’s details panel.</p>
          <button type="button" onClick={() => setPanelTab("overview")} className="mt-5 h-10 px-4 rounded-lg bg-blue-600 text-white text-[13px] font-semibold hover:bg-blue-700">
            Open {data.company_name || data.name} details
          </button>
        </div>
      </>)}

      {/* Manual section 11: the detail panel, opened from the customer page. Older blocks keep
          working inside their tab. */}
      {panelTab && (
        <CustomerPanel
          c={data}
          tab={panelTab}
          setTab={setPanelTab}
          onClose={() => setPanelTab(null)}
          salespeople={salespeopleList}
          notes={notes}
          actions={{
            onEdit: handleOpenEditModal,
            onGst: handleOpenGstModal,
            onDistributor: handleToggleDistributor,
            onRequestLimit: handleOpenLimitModal,
            onStatus: handleOpenStatusModal,
            onPayment: () => setShowPanelPayment(true),
            onLogCall: () => openCall(null),
            notesKey,
            onReload: reloadAll,
          }}
          slots={{
            limitRequests,
            kyc: (<>
          {/* KYC Documents & Photos Card */}
          <div className="bg-white rounded-xl border border-border shadow-sm p-4 sm:p-5">
            <h3 className="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
              <ImageIcon size={14}/> KYC Documents & Photos
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5 sm:gap-3 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
              {[
                { label: "GST Certificate", img: data.gst_image },
                { label: "PAN Card", img: data.pan_image },
                { label: "Aadhar Card", img: data.adhar_image },
                { label: "Visiting Card", img: data.visiting_card },
                { label: "Shop / Profile Photo", img: data.profilePic }
              ].map((doc, idx) => (
                <div key={idx} className="border border-slate-200 rounded-lg p-2 bg-slate-50 flex flex-col items-center justify-between text-center min-h-[110px]">
                  <span className="text-[11px] font-semibold text-slate-700 truncate w-full mb-1">{doc.label}</span>
                  {doc.img ? (
                    <div className="relative group w-full h-16 rounded overflow-hidden border border-slate-200 bg-white">
                      <img src={doc.img} alt={doc.label} className="w-full h-full object-cover" />
                      <a
                        href={doc.img}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white gap-1 text-[11px] font-bold"
                      >
                        <Eye size={14} /> View
                      </a>
                    </div>
                  ) : (
                    <div className="w-full h-16 rounded border border-dashed border-slate-200 flex flex-col items-center justify-center text-slate-400 bg-white">
                      <FileText size={18} className="mb-0.5 opacity-40" />
                      <span className="text-[10px]">Not Uploaded</span>
                    </div>
                  )}
                  {doc.img && (
                    <a
                      href={doc.img}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] text-blue-600 hover:underline font-medium mt-1"
                    >
                      View Full
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>

            </>),
            // Manual 15: devices per login (approve / sign out / remove), from CustomerDevice.
            devices: (<ShopDevices c={data} />),
            logins: (<>
          {/* Sub Customers Table (Staff) */}
          <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 border-b border-border bg-slate-50/50">
              <div>
                <h3 className="text-[14px] font-bold text-slate-800 flex items-center gap-2">
                  <ShieldCheck size={16} className="text-indigo-600"/> Logins
                </h3>
                <p className="text-[12px] text-slate-500 mt-0.5">Each mobile number that can sign in, with its own switches. A login never has more than its shop. Add, change or remove: owners only.</p>
              </div>
              {isOwnerUser && <button 
                onClick={() => {
                  setSubForm({ id: null, name: "", phone: "", email: "", allow_cart: true, allow_order: false, show_quantity: true, parent_customer_id: "" });
                  setShowSubModal(true);
                }} 
                className="vw-btn-primary h-9 px-4 text-[13px] flex items-center justify-center gap-2 shadow-sm w-full sm:w-auto"
              >
                <Plus size={16}/> Add login
              </button>}
            </div>
            <div className="overflow-x-auto overflow-y-auto max-h-[260px] w-full custom-scrollbar">
              <table className="w-full text-left text-[13px] min-w-[620px]">
                <thead className="bg-white border-b border-border sticky top-0 z-10 shadow-2xs">
                  <tr>
                    <th className="py-3 px-5 font-semibold text-slate-500">Staff Name</th>
                    <th className="py-3 px-5 font-semibold text-slate-500">Contact</th>
                    <th className="py-3 px-5 font-semibold text-slate-500">Permissions</th>
                    <th className="py-3 px-5 font-semibold text-slate-500 w-24 text-center">Status</th>
                    <th className="py-3 px-5 font-semibold text-slate-500 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.sub_customers?.length > 0 ? data.sub_customers.map(sub => (
                    <tr key={sub.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-5">
                        <div className="font-semibold text-slate-800">{sub.name}</div>
                        <div className="text-[11px] text-slate-400">Last seen {lastSeen(sub)}</div>
                      </td>
                      <td className="py-3 px-5 text-slate-600">{sub.phone}</td>
                      <td className="py-3 px-5">
                        <div className="flex flex-wrap gap-2">
                          {/* What the login can really do: its own switch and the shop's together (manual 11). */}
                          {[
                            ["Prices", sub.subcustomer_permissions?.hide_price !== true, "prices"],
                            ["Stock", sub.subcustomer_permissions?.show_quantity !== false, "availability"],
                            ["Cart", sub.subcustomer_permissions?.allow_cart !== false, "cart"],
                            ["Order", sub.subcustomer_permissions?.allow_order !== false, "order"],
                          ].map(([label, own, key]) => {
                            const shopOff = data.switches?.[key] === false;
                            const on = own && !shopOff;
                            return <span key={label} className={`px-2 py-1 rounded-md text-[10px] font-semibold border ${on ? "bg-emerald-50 text-emerald-700 border-emerald-100" : "bg-rose-50 text-rose-700 border-rose-100"}`}>{label}: {on ? "Yes" : shopOff && own ? "No (shop off)" : "No"}</span>;
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-5 text-center"><StatusPill status={sub.is_active ? "active" : "frozen"} /></td>
                      <td className="py-3 px-5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isOwnerUser && <>
                          <button onClick={() => {
                            setTransferData({ subId: sub.id, newParentId: "" }); setTransferShop(null);
                            setShowTransferModal(true);
                          }} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded transition-colors" title="Transfer to another Shop">
                            <ArrowRightLeft size={16} />
                          </button>
                          <button onClick={() => openEditSubModal(sub)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors" title="Edit">
                            <Edit size={16} />
                          </button>
                          <button onClick={() => handleToggleSubStatus(sub)} className={`p-1.5 rounded transition-colors ${sub.is_active ? "text-amber-600 hover:bg-amber-50" : "text-emerald-600 hover:bg-emerald-50"}`} title={sub.is_active ? "Deactivate" : "Activate"}>
                            {sub.is_active ? <PowerOff size={16} /> : <Power size={16} />}
                          </button>
                          </>}
                        </div>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={5} className="py-8 text-center text-slate-500 text-[13px]">No staff accounts added yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

            </>),
          }}
        />
      )}
      {showPanelPayment && (
        <AddPayment customer={{ _id: data._id, name: data.company_name || data.name }} outstanding={data.used_balance || 0} onClose={() => setShowPanelPayment(false)} onDone={() => { setShowPanelPayment(false); reloadAll(); }} />
      )}

      {/* Edit Profile Modal (Accounts & Sales Teams) */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl my-4 sm:my-8 max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Edit Customer Profile</h2>
                <p className="text-[12px] text-slate-500 mt-0.5">Update contact, KYC, and commercial tier settings.</p>
              </div>
              <button onClick={() => setShowEditModal(false)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 p-2 rounded-xl transition-colors">
                <X size={18}/>
              </button>
            </div>

            <form onSubmit={handleSaveEditProfile} className="p-4 sm:p-6 space-y-6 max-h-[calc(90vh-130px)] overflow-y-auto">
              {/* Contact Information */}
              <div>
                <h4 className="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-3">1. Contact & Identity</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Company / Shop Name *</label>
                    <input required value={editForm.company_name} onChange={e => setEditForm({...editForm, company_name: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Owner / Contact Name *</label>
                    <input required value={editForm.name} onChange={e => setEditForm({...editForm, name: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Email Address</label>
                    <input type="email" value={editForm.email} onChange={e => setEditForm({...editForm, email: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">WhatsApp Number</label>
                    <input value={editForm.whatsapp_number} onChange={e => setEditForm({...editForm, whatsapp_number: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                  </div>
                </div>
              </div>

              {/* Address */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-3">2. Address & Location</h4>
                <div className="space-y-3">
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Street Address</label>
                    <input value={editForm.address} onChange={e => setEditForm({...editForm, address: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[12px] font-semibold text-slate-700 mb-1">City</label>
                      <input value={editForm.city} onChange={e => setEditForm({...editForm, city: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                    </div>
                    <div>
                      <label className="block text-[12px] font-semibold text-slate-700 mb-1">State</label>
                      <input value={editForm.state} onChange={e => setEditForm({...editForm, state: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                    </div>
                    <div>
                      <label className="block text-[12px] font-semibold text-slate-700 mb-1">Pincode</label>
                      <input value={editForm.pincode} onChange={e => setEditForm({...editForm, pincode: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Manual 11: premises (from the shop), blank cheque and monthly target (set by Vishal) */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-3">Shop premises, cheque and target</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block">
                    <span className="block text-[12px] font-semibold text-slate-600 mb-1">Shop premises</span>
                    <select value={editForm.premises} onChange={e => setEditForm({ ...editForm, premises: e.target.value })} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-white">
                      <option value="">Not known</option>
                      <option value="own">Own</option>
                      <option value="rented">Rented</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 mt-5 text-[13px] text-slate-700 cursor-pointer">
                    <input type="checkbox" checked={!!editForm.blank_cheque} onChange={e => setEditForm({ ...editForm, blank_cheque: e.target.checked })} />
                    Blank cheque on file
                  </label>
                  {seesMoney && (
                    <label className="block">
                      <span className="block text-[12px] font-semibold text-slate-600 mb-1">Monthly target (₹)</span>
                      <input inputMode="numeric" value={editForm.monthly_target || ""} onChange={e => setEditForm({ ...editForm, monthly_target: e.target.value.replace(/\D/g, "") })} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-white" />
                    </label>
                  )}
                </div>
              </div>

              {/* Tax / Identity */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-3">3. Tax & Government IDs</h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">GST Number</label>
                    <input value={editForm.gst_no} onChange={e => setEditForm({...editForm, gst_no: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">PAN Number</label>
                    <input value={editForm.pan_number} onChange={e => setEditForm({...editForm, pan_number: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Aadhar Number</label>
                    <input value={editForm.adhar_number} onChange={e => setEditForm({...editForm, adhar_number: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" />
                  </div>
                </div>
              </div>

              {/* Commercial / Sales Settings */}
              <div className="pt-4 border-t border-slate-100">
                <h4 className="text-[12px] font-bold text-slate-400 uppercase tracking-wider mb-3">4. Commercial & Sales Governance</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Price grade</label>
                    <select value={editForm.pricing_tier} onChange={e => setEditForm({...editForm, pricing_tier: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-white focus:outline-none focus:border-blue-500">
                      {gradeOpts.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Payment Term</label>
                    <select value={editForm.payment_term} onChange={e => setEditForm({...editForm, payment_term: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-white focus:outline-none focus:border-blue-500">
                      <option value="cash">Cash (Pay First)</option>
                      <option value="1_week">1 Week Credit</option>
                      <option value="1_month">1 Month Credit</option>
                      <option value="credit_on_bills">Credit on Bills</option>
                      <option value="adjustment">Adjustment</option>
                      <option value="one_time">One Time</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Credit Limit (₹)</label>
                    <input type="number" min="0" disabled={!isOwner} value={editForm.credit_limit} onChange={e => setEditForm({...editForm, credit_limit: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500 disabled:opacity-60 disabled:cursor-not-allowed" />
                    {!isOwner && <p className="text-[11px] text-slate-400 mt-1">Only the owner can change this directly. Use "Request Limit Change".</p>}
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Assigned Salesperson</label>
                    <select value={editForm.assigned_salesperson} onChange={e => setEditForm({...editForm, assigned_salesperson: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-white focus:outline-none focus:border-blue-500">
                      <option value="">-- Direct / Unassigned --</option>
                      {salespeopleList.map(s => (
                        <option key={s._id} value={s._id}>{s.name} ({s.phone || s.email})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Preferred Courier</label>
                    <input value={editForm.preferred_courier} onChange={e => setEditForm({...editForm, preferred_courier: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500" placeholder="e.g. DTDC, Blue Dart, Delivery" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Courier type</label>
                    <select value={editForm.courier_mode} onChange={e => setEditForm({...editForm, courier_mode: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-slate-50/50 focus:bg-white focus:outline-none focus:border-blue-500">
                      <option value="Surface">By Surface</option>
                      <option value="Air">By Air</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Stock grades the shop may order</label>
                    <AllowedGradesPicker value={editForm.allowed_stock_grades} onChange={(list) => setEditForm({ ...editForm, allowed_stock_grades: list })} />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-slate-700 mb-1">Payment Grading</label>
                    <select value={editForm.payment_grade} onChange={e => setEditForm({...editForm, payment_grade: e.target.value})} className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] bg-white focus:outline-none focus:border-blue-500">
                      {PAYMENT_GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-4 flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowEditModal(false)} className="w-full sm:w-auto h-10 px-5 text-[13px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors">
                  Cancel
                </button>
                <button disabled={actionLoading === "edit-profile"} type="submit" className="w-full sm:w-auto h-10 px-6 flex items-center justify-center gap-2 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-all shadow-sm">
                  {actionLoading === "edit-profile" ? <Loader2 size={16} className="animate-spin" /> : "Save Profile Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Sub-Customer Modal (OTP Only - Password removed) */}
      {showSubModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg my-4 sm:my-8 max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center shrink-0">
              <div>
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  {subForm.id ? "Edit Staff Account" : "Add Staff / Sub-Customer"}
                </h2>
                <p className="text-[12px] text-slate-500 mt-1">
                  Staff logs in via Mobile Phone + OTP. No password required.
                </p>
              </div>
              <button onClick={() => setShowSubModal(false)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 p-2 rounded-xl transition-colors"><X size={18}/></button>
            </div>
            <form onSubmit={handleAddSub} className="p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[calc(90vh-130px)]">
              {!subForm.id && (
                <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg text-[12px] text-blue-800">
                  Staff member will automatically inherit the pricing tier and credit limit of <strong className="font-bold">{data.company_name}</strong>.
                </div>
              )}
              
              <div className="space-y-4">
                <div>
                  <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Staff Name <span className="text-red-500">*</span></label>
                  <input required value={subForm.name} onChange={e=>setSubForm({...subForm, name: e.target.value})} className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-slate-50/50 focus:bg-white" placeholder="Rahul Sharma" />
                </div>
                <div>
                  <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Phone Number (For OTP Login) <span className="text-red-500">*</span></label>
                  <input required value={subForm.phone} onChange={e=>setSubForm({...subForm, phone: e.target.value})} className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-slate-50/50 focus:bg-white" placeholder="9876543210" />
                </div>
              </div>

              <div className="pt-5 border-t border-slate-100">
                <h4 className="text-[13px] font-bold text-slate-800 mb-1 uppercase tracking-wider">Feature Restrictions</h4>
                <p className="text-[11px] text-slate-500 mb-4 font-medium">Pricing is hidden from staff by default.</p>
                <div className="space-y-3">
                  <label className="flex items-start gap-3 cursor-pointer p-3 border border-slate-100 rounded-lg hover:bg-slate-50 transition-colors">
                    <input type="checkbox" checked={subForm.allow_cart} onChange={e=>setSubForm({...subForm, allow_cart: e.target.checked})} className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4" />
                    <div>
                      <div className="text-[13px] font-bold text-slate-800">Allow Adding to Cart</div>
                      <div className="text-[11px] text-slate-500 font-medium">Can add/remove items in the cart on behalf of the shop.</div>
                    </div>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer p-3 border border-slate-100 rounded-lg hover:bg-slate-50 transition-colors">
                    <input type="checkbox" checked={subForm.allow_order} onChange={e=>setSubForm({...subForm, allow_order: e.target.checked})} className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4" />
                    <div>
                      <div className="text-[13px] font-bold text-slate-800">Allow Placing Orders</div>
                      <div className="text-[11px] text-slate-500 font-medium">Can finalise and place orders directly to the company.</div>
                    </div>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer p-3 border border-slate-100 rounded-lg hover:bg-slate-50 transition-colors">
                    <input type="checkbox" checked={subForm.show_quantity} onChange={e=>setSubForm({...subForm, show_quantity: e.target.checked})} className="mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4" />
                    <div>
                      <div className="text-[13px] font-bold text-slate-800">Allow Checking Stock Quantity</div>
                      <div className="text-[11px] text-slate-500 font-medium">Can view the live available stock quantities for products.</div>
                    </div>
                  </label>
                </div>
              </div>

              <div className="pt-4 flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-3 mt-2">
                <button type="button" onClick={() => setShowSubModal(false)} className="w-full sm:w-auto h-10 px-5 text-[13px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-xl transition-colors">Cancel</button>
                <button disabled={actionLoading === "sub"} type="submit" className="w-full sm:w-auto h-10 px-6 flex items-center justify-center gap-2 text-[13px] font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm shadow-blue-600/20 rounded-xl transition-all">
                  {actionLoading === "sub" ? <Loader2 size={16} className="animate-spin" /> : (subForm.id ? "Save Changes" : "Create Staff Account")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Sub-Customer Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm my-4 sm:my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center">
              <h2 className="text-md font-bold text-slate-900 flex items-center gap-2">Transfer Staff Account</h2>
              <button onClick={() => setShowTransferModal(false)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 p-1.5 rounded-xl transition-colors"><X size={16}/></button>
            </div>
            <form onSubmit={handleTransferSub} className="p-5 space-y-4">
              <p className="text-[12px] text-slate-600">
                Move this staff member to a different shop. They will lose access to <strong>{data.company_name}</strong> and inherit the new shop's pricing.
              </p>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Select New Target Shop <span className="text-red-500">*</span></label>
                {/* Approved shops only, 10 at a time, searched on the server, in your business only. */}
                <CustomerPicker
                  value={transferShop}
                  params={{ kind: "direct", exclude: [id] }}
                  onChange={(c) => { setTransferShop(c); setTransferData({ ...transferData, newParentId: c?._id || "" }); }}
                />
              </div>
              <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowTransferModal(false)} className="w-full sm:w-auto h-9 px-4 text-[12px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors">Cancel</button>
                <button disabled={actionLoading === "transfer"} type="submit" className="w-full sm:w-auto h-9 px-4 flex items-center justify-center gap-2 text-[12px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-all">
                  {actionLoading === "transfer" ? <Loader2 size={14} className="animate-spin" /> : "Transfer Now"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request Limit Increase Modal */}
      {showLimitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm my-4 sm:my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center">
              <h2 className="text-md font-bold text-slate-900 flex items-center gap-2">Request Limit Change</h2>
              <button onClick={() => setShowLimitModal(false)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 p-1.5 rounded-xl transition-colors"><X size={16}/></button>
            </div>
            <form onSubmit={handleRequestLimit} className="p-5 space-y-4">
              <div className="text-[12px] text-slate-500">Current Limit: <span className="font-bold text-slate-800">₹{(data.credit_limit || 0).toLocaleString()}</span></div>
              <div className="grid grid-cols-2 gap-2">
                {[["INCREASE", "Increase"], ["DECREASE", "Decrease"]].map(([key, label]) => (
                  <button key={key} type="button" onClick={() => setLimitForm({ ...limitForm, type: key })} className={`h-9 rounded-lg text-[12px] font-semibold border transition-colors ${limitForm.type === key ? (key === "DECREASE" ? "bg-rose-600 text-white border-rose-600" : "bg-blue-600 text-white border-blue-600") : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}>{label}</button>
                ))}
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">{limitForm.type === "DECREASE" ? "Decrease" : "Increase"} Amount (₹) <span className="text-red-500">*</span></label>
                <p className="text-[11px] text-slate-400 mb-1.5">Enter how much to {limitForm.type === "DECREASE" ? "take off" : "add to"} the current limit, not the new total.{limitForm.amount ? ` New limit: ₹${Math.max(0, (data.credit_limit || 0) + (limitForm.type === "DECREASE" ? -1 : 1) * Number(limitForm.amount)).toLocaleString()}` : ""}</p>
                <input required type="number" min="1" max={limitForm.type === "DECREASE" ? (data.credit_limit || 0) : undefined} value={limitForm.amount} onChange={e=>setLimitForm({...limitForm, amount: e.target.value})} className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-slate-50/50 focus:bg-white" placeholder="e.g. 20000" />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Reason <span className="text-red-500">*</span></label>
                <textarea required value={limitForm.reason} onChange={e=>setLimitForm({...limitForm, reason: e.target.value})} rows={3} className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-slate-50/50 focus:bg-white" placeholder={limitForm.type === "DECREASE" ? "Why should this customer's limit be reduced?" : "Why does this customer need a higher limit?"} />
              </div>
              <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowLimitModal(false)} className="w-full sm:w-auto h-9 px-4 text-[12px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors">Cancel</button>
                <button disabled={actionLoading === "limit"} type="submit" className="w-full sm:w-auto h-9 px-4 flex items-center justify-center gap-2 text-[12px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all">
                  {actionLoading === "limit" ? <Loader2 size={14} className="animate-spin" /> : "Submit Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Account Status Modal */}
      {showStatusModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm my-4 sm:my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center">
              <h2 className="text-md font-bold text-slate-900 flex items-center gap-2">Change Account Status</h2>
              <button onClick={() => setShowStatusModal(false)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 p-1.5 rounded-xl transition-colors"><X size={16}/></button>
            </div>
            <form onSubmit={handleChangeStatus} className="p-5 space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">New Status <span className="text-red-500">*</span></label>
                <select value={newStatus} onChange={e => setNewStatus(e.target.value)} className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white">
                  <option value="Hold">Hold — do not take any orders</option>
                  <option value="Short">Short — only the first stock grade</option>
                  <option value="Cash">Cash — pay first, then goods</option>
                  <option value="Credit">Credit — normal, up to limit</option>
                  <option value="Review">Review — staff decides manually</option>
                </select>
                {newStatus === "Cash" && (
                  <p className="text-[11px] text-amber-600 mt-1.5">Switching to Cash will reset this customer's Payment Term to "Cash" and Credit Limit to ₹0.</p>
                )}
                <p className="text-[12px] text-slate-500 mt-1.5">Customer sees: {customerSees(newStatus)}</p>
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Why <span className="text-red-500">*</span></label>
                <textarea rows={3} maxLength={300} value={statusReason} onChange={e => setStatusReason(e.target.value)} placeholder="e.g. Cheque bounced twice this month" className="w-full border border-slate-200 px-3 py-2 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" />
                <p className="text-[11px] text-slate-400 mt-1">Kept inside Vishal and written to the activity log. The shop never sees it.</p>
              </div>
              <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowStatusModal(false)} className="w-full sm:w-auto h-9 px-4 text-[12px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors">Cancel</button>
                <button disabled={actionLoading === "status"} type="submit" className="w-full sm:w-auto h-9 px-4 flex items-center justify-center gap-2 text-[12px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all">
                  {actionLoading === "status" ? <Loader2 size={14} className="animate-spin" /> : "Update Status"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Negotiated GST Rate Modal */}
      {showGstModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm my-4 sm:my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center">
              <h2 className="text-md font-bold text-slate-900 flex items-center gap-2">Change Negotiated GST Rate</h2>
              <button onClick={() => setShowGstModal(false)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 p-1.5 rounded-xl transition-colors"><X size={16}/></button>
            </div>
            <form onSubmit={handleChangeGstRate} className="p-5 space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">GST Rate (%) <span className="text-red-500">*</span></label>
                <input required type="number" min="0" step="0.01" value={newGstRate} onChange={e => setNewGstRate(e.target.value)} className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-slate-50/50 focus:bg-white" />
                <p className="text-[11px] text-slate-500 mt-1.5">This directly affects every invoice for this customer going forward. The change is logged.</p>
              </div>
              <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowGstModal(false)} className="w-full sm:w-auto h-9 px-4 text-[12px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors">Cancel</button>
                <button disabled={actionLoading === "gst-rate"} type="submit" className="w-full sm:w-auto h-9 px-4 flex items-center justify-center gap-2 text-[12px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all">
                  {actionLoading === "gst-rate" ? <Loader2 size={14} className="animate-spin" /> : "Update Rate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add CRM Note (Visit / Call Log) Modal */}
      {calling && (
        <CallWindow
          customerId={id}
          initial={callInitial}
          onClose={() => setCalling(false)}
          onSaved={() => { setOverviewKey((k) => k + 1); setNotesKey((k) => k + 1); fetchNotes(); }}
        />
      )}
      {showNoteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm my-4 sm:my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center">
              <h2 className="text-md font-bold text-slate-900 flex items-center gap-2">Add Visit / Call Note</h2>
              <button onClick={() => setShowNoteModal(false)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 p-1.5 rounded-xl transition-colors"><X size={16}/></button>
            </div>
            <form onSubmit={handleAddNote} className="p-5 space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Type</label>
                <select value={noteForm.type} onChange={e => setNoteForm({...noteForm, type: e.target.value})} className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-white">
                  <option value="Call">Call</option>
                  <option value="Visit">Visit</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Note <span className="text-red-500">*</span></label>
                <textarea required value={noteForm.note} onChange={e => setNoteForm({...noteForm, note: e.target.value})} rows={3} placeholder="Call/visit details, feedback, etc." className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-shadow bg-slate-50/50 focus:bg-white" />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Next Call Date (Optional)</label>
                <DateInput value={noteForm.next_call_date} onChange={(v) => setNoteForm({ ...noteForm, next_call_date: v })} ariaLabel="Next call date" />
              </div>
              <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowNoteModal(false)} className="w-full sm:w-auto h-9 px-4 text-[12px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors">Cancel</button>
                <button disabled={actionLoading === "note"} type="submit" className="w-full sm:w-auto h-9 px-4 flex items-center justify-center gap-2 text-[12px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all">
                  {actionLoading === "note" ? <Loader2 size={14} className="animate-spin" /> : "Save Note"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Approve Credit Limit Request Modal */}
      {showApproveLimitModal && selectedLimitRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm my-4 sm:my-8 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/80 flex justify-between items-center">
              <h2 className="text-md font-bold text-slate-900 flex items-center gap-2">Approve Credit Limit</h2>
              <button onClick={() => setShowApproveLimitModal(false)} className="text-slate-400 hover:text-slate-700 hover:bg-slate-200 p-1.5 rounded-xl transition-colors"><X size={16}/></button>
            </div>
            <form onSubmit={handleApproveLimitRequest} className="p-5 space-y-4">
              <div>
                <div className="text-[12px] text-slate-500">Current Limit: ₹{(data.credit_limit ?? selectedLimitRequest.current_limit)?.toLocaleString()}</div>
                <div className={`text-[12px] font-medium mt-0.5 ${selectedLimitRequest.change_type === "DECREASE" ? "text-rose-600" : "text-blue-600"}`}>Requested {selectedLimitRequest.change_type === "DECREASE" ? "decrease" : "increase"} of ₹{selectedLimitRequest.requested_amount?.toLocaleString()}</div>
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Approve {selectedLimitRequest.change_type === "DECREASE" ? "Decrease" : "Increase"} Amount (₹) <span className="text-red-500">*</span></label>
                <input required type="number" min="1" value={approveLimitAmount} onChange={e=>setApproveLimitAmount(e.target.value)} className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-shadow bg-slate-50/50 focus:bg-white" />
                <p className="text-[11px] text-slate-500 mt-2">
                  New Credit Limit will be: <span className="font-bold text-emerald-700">₹{Math.max(0, (data.credit_limit ?? selectedLimitRequest.current_limit ?? 0) + (selectedLimitRequest.change_type === "DECREASE" ? -1 : 1) * (parseFloat(approveLimitAmount) || 0)).toLocaleString()}</span>
                </p>
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">Remarks (Optional)</label>
                <input value={approveLimitRemarks} onChange={e=>setApproveLimitRemarks(e.target.value)} placeholder="E.g. Approved for festive season" className="w-full border border-slate-200 px-3 py-2.5 rounded-lg text-[13px] focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-shadow bg-slate-50/50 focus:bg-white" />
              </div>
              <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowApproveLimitModal(false)} className="w-full sm:w-auto h-9 px-4 text-[12px] font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors">Cancel</button>
                <button disabled={actionLoading === "approve-limit"} type="submit" className="w-full sm:w-auto h-9 px-4 flex items-center justify-center gap-2 text-[12px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-all">
                  {actionLoading === "approve-limit" ? <Loader2 size={14} className="animate-spin" /> : "Confirm Approval"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sub-Customer Bound Devices & Reset Modal */}

      {confirmDialog}
    </div>
  );
}
