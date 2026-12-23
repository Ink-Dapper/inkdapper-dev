import nodemailer from "nodemailer";
import { escapeHtml } from "../config/security.js";
import dotenv from "dotenv";
import { emitAutopilotEvent } from "../services/autopilot.js";

dotenv.config();

// Reuse the same mail transport configuration used elsewhere in the app.
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// Where bulk enquiries are delivered.
const BULK_INBOX = process.env.BULK_ENQUIRY_EMAIL || process.env.EMAIL_USER || "support@inkdapper.com";

// Handle a bulk / custom order enquiry from the Bulk Order page.
const submitBulkEnquiry = async (req, res) => {
  try {
    const { name, phone, email, organization, quantity, productType, message } = req.body || {};

    // Minimal validation — name, phone and quantity are the essentials.
    if (!name || !phone || !quantity) {
      return res.json({
        success: false,
        message: "Name, phone number and quantity are required.",
      });
    }

    const safeQuantity = Number(quantity);
    if (!Number.isFinite(safeQuantity) || safeQuantity < 1) {
      return res.json({ success: false, message: "Please enter a valid quantity." });
    }

    // Hand the lead to Autopilot (owner alert, auto-reply, AI quote, follow-up)
    emitAutopilotEvent("bulk.enquiry", {
      name: String(name).slice(0, 120),
      phone: String(phone).slice(0, 20),
      email: email ? String(email).slice(0, 160) : "",
      organization: organization ? String(organization).slice(0, 160) : "",
      quantity: safeQuantity,
      productType: productType ? String(productType).slice(0, 80) : "",
      message: (message || "").toString().slice(0, 2000),
    });

    const e = escapeHtml;
    const html = `
      <h2>New Bulk / Custom Order Enquiry</h2>
      <table style="border-collapse:collapse">
        <tr><td style="padding:4px 10px"><b>Name</b></td><td style="padding:4px 10px">${e(name)}</td></tr>
        <tr><td style="padding:4px 10px"><b>Phone</b></td><td style="padding:4px 10px">${e(phone)}</td></tr>
        <tr><td style="padding:4px 10px"><b>Email</b></td><td style="padding:4px 10px">${e(email || "-")}</td></tr>
        <tr><td style="padding:4px 10px"><b>Organization</b></td><td style="padding:4px 10px">${e(organization || "-")}</td></tr>
        <tr><td style="padding:4px 10px"><b>Quantity</b></td><td style="padding:4px 10px">${safeQuantity}</td></tr>
        <tr><td style="padding:4px 10px"><b>Product type</b></td><td style="padding:4px 10px">${e(productType || "-")}</td></tr>
        <tr><td style="padding:4px 10px"><b>Message</b></td><td style="padding:4px 10px">${e((message || "-").toString().slice(0, 2000))}</td></tr>
      </table>
    `;

    // Email the enquiry to the team. If mail credentials are missing, we still
    // return success so the customer isn't blocked — the enquiry is logged.
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_USER || "inkdapper@gmail.com",
        to: BULK_INBOX,
        replyTo: email || undefined,
        subject: `Bulk enquiry: ${safeQuantity} pcs — ${String(name).replace(/\s+/g, " ").slice(0, 80)}`,
        html,
      });
    } catch (mailErr) {
      console.error("Bulk enquiry email failed (logged instead):", mailErr.message);
      console.log("BULK ENQUIRY:", { name, phone, email, organization, quantity: safeQuantity, productType, message });
    }

    res.json({
      success: true,
      message: "Thanks! Our team will contact you shortly with a quote.",
    });
  } catch (error) {
    console.error("submitBulkEnquiry error:", error);
    res.json({ success: false, message: error.message });
  }
};

export { submitBulkEnquiry };
