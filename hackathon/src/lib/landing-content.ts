/**
 * Landing-page copy that isn't edited from /admin/setup (dates and the schedule are). Items marked `placeholder: true` are stand-ins until the organisers
 * confirm them — they render with a "To be confirmed" tag so nobody mistakes them for final.
 */


import { isLocalDemo } from "./demo";

export const PRIZES = [
  { place: "1st", title: "Winner", detail: "To be announced", placeholder: true },
  { place: "2nd", title: "Runner-up", detail: "To be announced", placeholder: true },
  { place: "3rd", title: "Second runner-up", detail: "To be announced", placeholder: true },
  { place: "★", title: "Track winners", detail: "Best team in each track", placeholder: true },
].map((prize, i) => isLocalDemo() ? { ...prize, detail: ["Sample prize · ₹25,000", "Sample prize · ₹15,000", "Sample prize · ₹10,000", "Sample recognition per track"][i], placeholder: false } : prize);

export const FAQS = [
  {
    q: "Who can take part?",
    a: "College students and young innovators. Teams register online, and every member signs in with their own email.",
    placeholder: true,
  },
  { q: "How big can a team be?", a: "It depends on the track — the size is shown on each track below. Most tracks allow up to 4 members.", placeholder: false },
  {
    q: "How much does it cost?",
    a: "Each track lists its fee — either per team or per member — plus GST. Meals, the overnight rest area and T-shirts are optional add-ons you choose at checkout.",
    placeholder: false,
  },
  { q: "Do we have to stay overnight?", a: "It's a 24-hour hackathon, so teams build through the night. A rest area is available as an add-on.", placeholder: false },
  {
    q: "How do we pay?",
    a: "Securely on this site through Razorpay — UPI, cards or netbanking. Your team lead pays once for the whole team and gets a PDF receipt for college reimbursement.",
    placeholder: false,
  },
  { q: "What should we bring?", a: "Laptops, chargers, any hardware you need, and your college ID. Your QR pass is on your dashboard.", placeholder: false },
  { q: "Can we get a refund?", a: "The refund policy will be published by the organisers before registration opens.", placeholder: true },
].map((faq) => isLocalDemo() && faq.placeholder ? {
  ...faq,
  a: faq.q === "Can we get a refund?"
    ? "This is a local demonstration with simulated payments. No money is collected, so there is nothing to refund. Real refund terms must be supplied by the organisers before launch."
    : "Use fictional student profiles for this demonstration. Eligibility for the real event will be confirmed by the organisers.",
  placeholder: false,
} : faq);

export const CONTACT_EMAIL = "yrc@eec.srmrmp.edu.in";
