// import { useState } from "react";
// import {
//   ArrowRight,
//   Shield,
//   Zap,
//   Globe,
//   Code,
//   Check,
//   Menu,
//   X,
//   //   ChevronDown,
//   Copy,
//   CheckCircle,
// } from "lucide-react";
// import { Link } from "react-router-dom";

// const LandingPage = () => {
//   const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
//   const [activeTab, setActiveTab] = useState("nodejs");
//   const [copiedCode, setCopiedCode] = useState(false);

//   const codeExamples: any = {
//     nodejs: `// EBINUM creates payments intelligently, choosing the safest, most successful route automatically
// // Install the SDK
// npm install @yourplatform/payments

// // Initialize the client
// import { PaymentClient } from '@yourplatform/payments';

// const client = new PaymentClient({
//   apiKey: 'sk_test_...',
//   environment: 'test'
// });

// // Create a payment intent
// const intent = await client.paymentIntents.create({
//   amount: 5000,
//   description: 'Order #1234',
//   merchantCustomerRef: 'customer_abc'
// });

// // Confirm the payment
// await client.paymentIntents.confirm(intent.id);

// // Process the payment
// const result = await client.paymentIntents.process(intent.id, {
//   paymentMethod: 'CARD',
//   cardLast4: '4242',
//   cardBrand: 'visa'
// });

// console.log('Payment successful:', result.transactionId);`,

//     python: `# Risk score returned with every transaction
// # Use it to reduce chargebacks and improve success rates
// # Install the SDK
// pip install yourplatform-payments

// # Initialize the client
// from yourplatform import PaymentClient

// client = PaymentClient(
//     api_key='sk_test_...',
//     environment='test'
// )

// # Create a payment intent
// intent = client.payment_intents.create(
//     amount=5000,
//     description='Order #1234',
//     merchant_customer_ref='customer_abc'
// )

// # Confirm and process
// client.payment_intents.confirm(intent['id'])
// result = client.payment_intents.process(
//     intent['id'],
//     payment_method='CARD',
//     card_last4='4242',
//     card_brand='visa'
// )

// print(f"Payment successful: {result['transaction_id']}")`,

//     curl: `# Integration takes under 10 minutes. No hidden complexity.
// # Create a payment intent
// curl https://api.yourplatform.com/v1/test/create-intent \\
//   -H "Authorization: Bearer sk_test_..." \\
//   -H "Content-Type: application/json" \\
//   -d '{
//     "amount": 5000,
//     "description": "Order #1234",
//     "merchantCustomerRef": "customer_abc"
//   }'

// # Confirm the payment intent
// curl -X POST https://api.yourplatform.com/v1/test/confirm-intent/{INTENT_ID} \\
//   -H "Authorization: Bearer sk_test_..."

// # Process the payment
// curl -X POST https://api.yourplatform.com/v1/test/process-payment/{INTENT_ID} \\
//   -H "Authorization: Bearer sk_test_..." \\
//   -H "Content-Type: application/json" \\
//   -d '{
//     "paymentMethod": "CARD",
//     "cardLast4": "4242",
//     "cardBrand": "visa"
//   }'`,
//   };

//   const handleCopy = () => {
//     navigator.clipboard.writeText(codeExamples[activeTab]);
//     setCopiedCode(true);
//     setTimeout(() => setCopiedCode(false), 2000);
//   };

//   return (
//     <div className="min-h-screen bg-linear-to-br from-slate-50 via-white to-slate-50">
//       {/* Navigation */}
//       <nav className="fixed top-0 w-full bg-white/80 backdrop-blur-md border-b border-slate-200 z-50">
//         <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
//           <div className="flex justify-between items-center h-16">
//             <div className="flex items-center space-x-2">
//               <div className="w-8 h-8 bg-linear-to-br from-blue-600 to-purple-600 rounded-lg"></div>
//               <span className="text-xl font-bold bg-linear-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
//                 EBINUM
//               </span>
//             </div>

//             <div className="hidden md:flex items-center space-x-8">
//               <a
//                 href="#features"
//                 className="text-slate-600 hover:text-slate-900 transition"
//               >
//                 Features
//               </a>
//               <a
//                 href="#docs"
//                 className="text-slate-600 hover:text-slate-900 transition"
//               >
//                 Documentation
//               </a>
//               {/* <a
//                 href="#pricing"
//                 className="text-slate-600 hover:text-slate-900 transition"
//               >
//                 Pricing
//               </a> */}
//               {/* <button className="px-4 py-2 text-blue-600 hover:bg-blue-50 rounded-lg transition">
//                 Sign In
//               </button>
//               <button className="px-4 py-2 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:shadow-lg transition">
//                 Get Started
//               </button> */}
//               <Link
//                 to="/login"
//                 className="block w-full text-center px-4 py-2 text-blue-600 border border-blue-600 rounded-lg"
//               >
//                 Sign In
//               </Link>

//               {/* <Link
//                 to="/login"
//                 className="block w-full text-center px-4 py-2 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-lg"
//               >
//                 Get Started
//               </Link> */}
//             </div>

//             <button
//               className="md:hidden"
//               onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
//             >
//               {mobileMenuOpen ? <X /> : <Menu />}
//             </button>
//           </div>
//         </div>

//         {/* Mobile Menu */}
//         {mobileMenuOpen && (
//           <div className="md:hidden bg-white border-t border-slate-200">
//             <div className="px-4 py-4 space-y-3">
//               <a
//                 href="#features"
//                 className="block text-slate-600 hover:text-slate-900"
//               >
//                 Features
//               </a>
//               <a
//                 href="#docs"
//                 className="block text-slate-600 hover:text-slate-900"
//               >
//                 Documentation
//               </a>
//               {/* <a
//                 href="#pricing"
//                 className="block text-slate-600 hover:text-slate-900"
//               >
//                 Pricing
//               </a> */}
//               {/* <button className="w-full px-4 py-2 text-blue-600 border border-blue-600 rounded-lg">
//                 Sign In
//               </button>
//               <button className="w-full px-4 py-2 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-lg">
//                 Get Started
//               </button> */}
//               <Link
//                 to="/login"
//                 className="block w-full text-center px-4 py-2 text-blue-600 border border-blue-600 rounded-lg"
//               >
//                 Sign In
//               </Link>

//               {/* <Link
//                 to="/login"
//                 className="block w-full text-center px-4 py-2 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-lg"
//               >
//                 Get Started /
//               </Link> */}
//             </div>
//           </div>
//         )}
//       </nav>

//       {/* Hero Section */}
//       <section className="pt-32 pb-20 px-4">
//         <div className="max-w-7xl mx-auto">
//           <div className="text-center max-w-4xl mx-auto">
//             <div className="inline-flex items-center space-x-2 bg-blue-50 text-blue-600 px-4 py-2 rounded-full text-sm font-medium mb-8">
//               <Shield className="w-4 h-4" />
//               <span>Enterprise-grade payment infrastructure</span>
//             </div>

//             {/* <h1 className="text-5xl md:text-6xl font-bold text-slate-900 mb-6 leading-tight">
//               Payments infrastructure
//               <span className="bg-linear-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
//                 {" "}
//                 for developers
//               </span>
//             </h1> */}
//             <h1 className="text-5xl md:text-6xl font-bold text-slate-900 mb-6 leading-tight">
//               Payments that do more than move money
//               <span className="bg-linear-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
//                 — They think for you
//               </span>
//             </h1>

//             <p className="text-xl text-slate-600 mb-10 leading-relaxed">
//               EBINUM doesn&apos;t just process payments. It removes friction,
//               reduces risk, saves money, and gives intelligence others don’t —
//               in real-time, for every transaction.
//             </p>

//             <div className="flex flex-col sm:flex-row gap-4 justify-center">
//               <button className="px-8 py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:shadow-xl transition flex items-center justify-center space-x-2 text-lg font-medium">
//                 <span>Start building</span>
//                 <ArrowRight className="w-5 h-5" />
//               </button>
//               <button className="px-8 py-4 bg-white text-slate-900 rounded-lg border-2 border-slate-200 hover:border-slate-300 transition flex items-center justify-center space-x-2 text-lg font-medium">
//                 <Code className="w-5 h-5" />
//                 <span>View docs</span>
//               </button>
//             </div>

//             <p className="mt-8 text-sm text-slate-500">
//               No credit card required • Free test mode • Trusted by merchants
//               transaction
//             </p>
//           </div>
//         </div>
//       </section>

//       {/* Code Example Section */}
//       <section className="py-20 px-4 bg-slate-900">
//         <div className="max-w-6xl mx-auto">
//           <div className="text-center mb-12">
//             <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
//               Integrate in minutes
//             </h2>
//             <p className="text-xl text-slate-400">
//               Simple, elegant APIs that get you up and running fast
//             </p>
//           </div>

//           <div className="bg-slate-800 rounded-xl overflow-hidden border border-slate-700 shadow-2xl">
//             {/* Code Tabs */}
//             <div className="flex items-center justify-between px-6 py-3 border-b border-slate-700 bg-slate-800/50">
//               <div className="flex space-x-4">
//                 {["nodejs", "python", "curl"].map((lang) => (
//                   <button
//                     key={lang}
//                     onClick={() => setActiveTab(lang)}
//                     className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
//                       activeTab === lang
//                         ? "bg-slate-700 text-white"
//                         : "text-slate-400 hover:text-white"
//                     }`}
//                   >
//                     {lang === "nodejs"
//                       ? "Node.js"
//                       : lang === "python"
//                       ? "Python"
//                       : "cURL"}
//                   </button>
//                 ))}
//               </div>
//               <button
//                 onClick={handleCopy}
//                 className="flex items-center space-x-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 rounded text-sm text-slate-300 transition"
//               >
//                 {copiedCode ? (
//                   <>
//                     <CheckCircle className="w-4 h-4" />
//                     <span>Copied!</span>
//                   </>
//                 ) : (
//                   <>
//                     <Copy className="w-4 h-4" />
//                     <span>Copy</span>
//                   </>
//                 )}
//               </button>
//             </div>

//             {/* Code Content */}
//             <div className="p-6 overflow-x-auto">
//               <pre className="text-slate-300 text-sm leading-relaxed">
//                 <code>{codeExamples[activeTab]}</code>
//               </pre>
//             </div>
//           </div>
//         </div>
//       </section>

//       {/* Features Section */}
//       <section id="features" className="py-20 px-4">
//         <div className="max-w-7xl mx-auto">
//           <div className="text-center mb-16">
//             <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
//               Everything you need to accept payments
//             </h2>
//             <p className="text-xl text-slate-600">
//               Powerful features that scale with your business
//             </p>
//           </div>

//           <div className="grid md:grid-cols-3 gap-8">
//             {[
//               {
//                 icon: <Zap className="w-6 h-6" />,
//                 title: "Remove Friction",
//                 description:
//                   "Simplify payments for your customers and your team — seamless checkout, fast integration, no unnecessary challenges.",
//               },
//               {
//                 icon: <Shield className="w-6 h-6" />,
//                 title: "Reduce Risk",
//                 description:
//                   "Advanced behavioral AI monitors transactions in real-time to prevent fraud and chargebacks before they happen.",
//               },
//               {
//                 icon: <Globe className="w-6 h-6" />,
//                 title: "Save Money",
//                 description:
//                   "Intelligent routing and retry logic maximize success rates, minimize fees, and keep more revenue in your pocket.",
//               },
//               {
//                 icon: <Code className="w-6 h-6" />,
//                 title: "Actionable Intelligence",
//                 description:
//                   "Get insights on users, trends, and transactions that no other payment processor provides — your money, smarter.",
//               },
//               {
//                 icon: <Check className="w-6 h-6" />,
//                 title: "Transparent Decisions",
//                 description:
//                   "Every payment has a clear explanation: why it was approved, declined, or flagged — complete visibility for merchants.",
//               },
//               {
//                 icon: <Shield className="w-6 h-6" />,
//                 title: "Real-time Monitoring",
//                 description:
//                   "Track transactions, risk scores, and potential savings in real-time on your dashboard — actionable metrics at your fingertips.",
//               },
//             ].map((feature, i) => (
//               <div
//                 key={i}
//                 className="p-6 bg-white rounded-xl border border-slate-200 hover:shadow-lg transition"
//               >
//                 <div className="w-12 h-12 bg-linear-to-br from-blue-600 to-purple-600 rounded-lg flex items-center justify-center text-white mb-4">
//                   {feature.icon}
//                 </div>
//                 <h3 className="text-xl font-semibold text-slate-900 mb-2">
//                   {feature.title}
//                 </h3>
//                 <p className="text-slate-600">{feature.description}</p>
//               </div>
//             ))}
//           </div>
//         </div>
//       </section>

//       {/* Documentation Preview */}
//       <section id="docs" className="py-20 px-4 bg-slate-50">
//         <div className="max-w-7xl mx-auto">
//           <div className="text-center mb-16">
//             <h2 className="text-3xl md:text-4xl font-bold text-slate-900 mb-4">
//               Comprehensive documentation
//             </h2>
//             <p className="text-xl text-slate-600">
//               Get started quickly with our detailed guides and API reference
//             </p>
//           </div>

//           <div className="grid md:grid-cols-2 gap-8">
//             {[
//               {
//                 title: "Quickstart Guide",
//                 description:
//                   "Get your first payment working in under 10 minutes",
//                 time: "5 min read",
//                 topics: [
//                   "Setup",
//                   "Authentication",
//                   "Create Payment",
//                   "Webhooks",
//                 ],
//               },
//               {
//                 title: "API Reference",
//                 description:
//                   "Complete reference for all endpoints and parameters",
//                 time: "Reference",
//                 topics: ["Payment Intents", "Refunds", "Disputes", "Analytics"],
//               },
//               {
//                 title: "Testing Guide",
//                 description:
//                   "Test your integration with our sandbox environment",
//                 time: "10 min read",
//                 topics: [
//                   "Test Cards",
//                   "Simulation",
//                   "Error Codes",
//                   "Best Practices",
//                 ],
//               },
//               {
//                 title: "Security & Compliance",
//                 description: "Learn about our security measures and compliance",
//                 time: "8 min read",
//                 topics: [
//                   "PCI DSS",
//                   "Fraud Prevention",
//                   "KYC",
//                   "Data Protection",
//                 ],
//               },
//             ].map((doc, i) => (
//               <div
//                 key={i}
//                 className="p-6 bg-white rounded-xl border border-slate-200 hover:shadow-lg transition cursor-pointer group"
//               >
//                 <div className="flex items-start justify-between mb-4">
//                   <h3 className="text-xl font-semibold text-slate-900 group-hover:text-blue-600 transition">
//                     {doc.title}
//                   </h3>
//                   <span className="text-sm text-slate-500">{doc.time}</span>
//                 </div>
//                 <p className="text-slate-600 mb-4">{doc.description}</p>
//                 <div className="flex flex-wrap gap-2">
//                   {doc.topics.map((topic, j) => (
//                     <span
//                       key={j}
//                       className="px-3 py-1 bg-slate-100 text-slate-700 rounded-full text-sm"
//                     >
//                       {topic}
//                     </span>
//                   ))}
//                 </div>
//               </div>
//             ))}
//           </div>

//           <div className="text-center mt-12">
//             <button className="px-8 py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:shadow-xl transition flex items-center justify-center space-x-2 text-lg font-medium mx-auto">
//               <span>View full documentation</span>
//               <ArrowRight className="w-5 h-5" />
//             </button>
//           </div>
//         </div>
//       </section>

//       {/* CTA Section */}
//       <section className="py-20 px-4">
//         <div className="max-w-4xl mx-auto text-center">
//           <h2 className="text-3xl md:text-5xl font-bold text-slate-900 mb-6">
//             Ready to see payments with intelligence?
//           </h2>
//           <p className="text-xl text-slate-600 mb-10">
//             EBINUM is already helping merchants process payments faster, safer,
//             and smarter. Try it today in free test mode.
//           </p>
//           <div className="flex flex-col sm:flex-row gap-4 justify-center">
//             <button className="px-8 py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:shadow-xl transition flex items-center justify-center space-x-2 text-lg font-medium">
//               <span>Start free test mode</span>
//               <ArrowRight className="w-5 h-5" />
//             </button>
//             <button className="px-8 py-4 bg-white text-slate-900 rounded-lg border-2 border-slate-200 hover:border-slate-300 transition text-lg font-medium">
//               Contact sales
//             </button>
//           </div>
//         </div>
//       </section>

//       {/* Footer */}
//       <footer className="bg-slate-900 text-slate-400 py-12 px-4">
//         <div className="max-w-7xl mx-auto">
//           <div className="grid md:grid-cols-4 gap-8 mb-8">
//             <div>
//               <div className="flex items-center space-x-2 mb-4">
//                 <div className="w-8 h-8 bg-linear-to-br from-blue-600 to-purple-600 rounded-lg"></div>
//                 <span className="text-xl font-bold text-white">EBINUM</span>
//               </div>
//               <p className="text-sm">Payment infrastructure for the internet</p>
//             </div>

//             {[
//               {
//                 title: "Product",
//                 links: ["Features", "Pricing", "Security", "Roadmap"],
//               },
//               {
//                 title: "Developers",
//                 links: ["Documentation", "API Reference", "SDKs", "Status"],
//               },
//               {
//                 title: "Company",
//                 links: ["About", "Blog", "Careers", "Contact"],
//               },
//             ].map((col, i) => (
//               <div key={i}>
//                 <h4 className="text-white font-semibold mb-4">{col.title}</h4>
//                 <ul className="space-y-2">
//                   {col.links.map((link, j) => (
//                     <li key={j}>
//                       <a href="#" className="hover:text-white transition">
//                         {link}
//                       </a>
//                     </li>
//                   ))}
//                 </ul>
//               </div>
//             ))}
//           </div>

//           <div className="pt-8 border-t border-slate-800 text-center text-sm">
//             <p>© 2025 EBINUM. All rights reserved.</p>
//           </div>
//         </div>
//       </footer>
//     </div>
//   );
// };

// export default LandingPage;

// import { useState, useEffect } from "react";
// import {
//   // ArrowRight,
//   Shield,
//   Zap,
//   Globe,
//   Code,
//   Check,
//   Menu,
//   X,
//   Sparkles,
//   TrendingUp,
//   Lock,
// } from "lucide-react";
// import axios from "axios";
// import transactionView from "@/assets/transactions.png";
// import transactionIntelligence from "@/assets/transaction-intelli.png";
// import riskIntelligence from "@/assets/risk-intelli.png";
// const LandingPage = () => {
//   const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
//   const [scrolled, setScrolled] = useState(false);

//   const [formData, setFormData] = useState({
//     email: "",
//     role: "",
//     country: "",
//     message: "",
//   });
//   const [isSubmitting, setIsSubmitting] = useState(false);
//   const [submitStatus, setSubmitStatus] = useState<{
//     type: "success" | "error" | null;
//     message: string;
//   }>({ type: null, message: "" });

//   useEffect(() => {
//     const handleScroll = () => setScrolled(window.scrollY > 20);
//     window.addEventListener("scroll", handleScroll);
//     return () => window.removeEventListener("scroll", handleScroll);
//   }, []);

//   const handleInputChange = (
//     e: React.ChangeEvent<
//       HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
//     >,
//   ) => {
//     const { name, value } = e.target;
//     setFormData((prev) => ({ ...prev, [name]: value }));
//   };
//   const MERCHANT_URL = import.meta.env.VITE_MERCHANT_URL;
//   const handleSubmit = async (e: React.FormEvent) => {
//     e.preventDefault();
//     setIsSubmitting(true);
//     setSubmitStatus({ type: null, message: "" });

//     try {
//       const response = await axios.post(
//         `${MERCHANT_URL}/v1/early-access`,
//         formData,
//         {
//           headers: { "Content-Type": "application/json" },
//         },
//       );

//       setSubmitStatus({
//         type: "success",
//         message: response.data.message,
//       });
//       setFormData({ email: "", role: "", country: "", message: "" });
//     } catch (error: any) {
//       setSubmitStatus({
//         type: "error",
//         message:
//           error.response?.data?.error ||
//           "Something went wrong. Please try again.",
//       });
//     } finally {
//       setIsSubmitting(false);
//     }
//   };

//   return (
//     <div className="min-h-screen bg-linear-to-br from-slate-50 via-white to-blue-50">
//       {/* Background */}
//       <div className="fixed inset-0 overflow-hidden pointer-events-none">
//         <div className="absolute top-20 left-10 w-72 h-72 bg-blue-400 rounded-full blur-3xl opacity-10 animate-pulse" />
//         <div className="absolute top-40 right-10 w-72 h-72 bg-purple-400 rounded-full blur-3xl opacity-10 animate-pulse delay-1000" />
//         <div className="absolute -bottom-20 left-1/2 w-72 h-72 bg-pink-400 rounded-full blur-3xl opacity-10 animate-pulse delay-2000" />
//       </div>

//       {/* NAV */}
//       <nav
//         className={`fixed top-0 w-full z-50 transition-all duration-300 ${
//           scrolled ? "bg-white/90 backdrop-blur-xl shadow-lg" : "bg-transparent"
//         }`}
//       >
//         <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
// <div className="flex items-center space-x-3">
//   <img
//     src="/ebinum-logo.svg"
//     alt="EBINUM"
//     className="h-8 md:h-9"
//   />
// </div>

//           <div className="hidden md:flex items-center space-x-8">
//             <a href="#features" className="text-slate-700 hover:text-blue-600">
//               Features
//             </a>
//             <a href="#preview" className="text-slate-700 hover:text-blue-600">
//               Preview
//             </a>
//             <a
//               href="#early-access"
//               className="px-6 py-2.5 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-full"
//             >
//               Get Early Access
//             </a>
//           </div>

//           <button
//             className="md:hidden p-2"
//             onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
//           >
//             {mobileMenuOpen ? <X /> : <Menu />}
//           </button>
//         </div>
//       </nav>

//       {/* HERO */}
//       <section className="pt-32 pb-24 px-6 text-center">
//         <div className="max-w-5xl mx-auto">
//           <div className="inline-flex items-center space-x-2 bg-blue-50 text-blue-600 px-5 py-2.5 rounded-full mb-8 border">
//             <img
//   src="/ebinum-favicon.svg"
//   alt="EBINUM mark"
//   className="h-14 mx-auto mb-6"
// />
//             <Sparkles className="w-4 h-4" />
//             <span>Beyond payments into intelligence</span>
//           </div>

//           <h1 className="text-5xl md:text-7xl font-extrabold mb-8">
//             Payments that do more than
//             <br />
//             <span className="bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
//               move money
//             </span>
//           </h1>

//           <p className="text-xl md:text-2xl text-slate-600 mb-12 max-w-3xl mx-auto">
//             EBINUM is building a payment intelligence network for Europe's most
//             complex payment environments — designed to help merchants
//             understand, optimize, and protect every transaction.
//           </p>

//           <button
//             onClick={() =>
//               document
//                 .getElementById("early-access")
//                 ?.scrollIntoView({ behavior: "smooth" })
//             }
//             className="px-8 py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-full text-lg font-semibold"
//           >
//             Request Early Access
//           </button>

//           <div className="mt-10 flex justify-center space-x-8 text-sm text-slate-500">
//             <div className="flex items-center space-x-2">
//               <Lock className="w-4 h-4" />
//               <span>Invite-only access</span>
//             </div>
//             <div className="flex items-center space-x-2">
//               <TrendingUp className="w-4 h-4" />
//               <span>Launching in Europe</span>
//             </div>
//           </div>
//         </div>
//       </section>

//       {/* STATS */}
//       <section className="py-12 bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 text-white">
//         <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-8 text-center">
//           <div>
//             <div className="text-4xl font-bold">99.9%</div>
//             <div className="text-blue-100">Uptime Target</div>
//           </div>
//           <div>
//             <div className="text-4xl font-bold">&lt;200ms</div>
//             <div className="text-purple-100">Response Time</div>
//           </div>
//           <div>
//             <div className="text-4xl font-bold">EU → Global</div>
//             <div className="text-pink-100">Expansion Strategy</div>
//           </div>
//         </div>
//       </section>

//       {/* PRODUCT PREVIEW */}
//       <section id="preview" className="py-24 px-6 bg-slate-50">
//         <div className="max-w-7xl mx-auto text-center mb-16">
//           <h2 className="text-4xl md:text-5xl font-bold mb-6">
//             See EBINUM in Action
//           </h2>
//           <p className="text-xl text-slate-600 max-w-2xl mx-auto">
//             A glimpse into the platform that's redefining payment infrastructure
//           </p>
//         </div>

//         <div className="max-w-6xl mx-auto space-y-12">
//           {/* Screenshot 1 */}
//           <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
//             <div className="p-6 border-b bg-slate-50">
//               <h3 className="text-xl font-bold">Transaction View</h3>
//               <p className="text-slate-600">Every transaction, occurred</p>
//             </div>
//             <div className="p-4 bg-slate-100">
//               <img
//                 src={transactionView}
//                 alt="EBINUM Transaction View"
//                 className="w-full rounded-lg shadow-lg"
//               />
//             </div>
//           </div>

//           {/* Screenshot 2 */}
//           <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
//             <div className="p-6 border-b bg-slate-50">
//               <h3 className="text-xl font-bold">Transaction Intelligence</h3>
//               <p className="text-slate-600">Every payment, fully understood.</p>
//             </div>
//             <div className="p-4 bg-slate-100">
//               <img
//                 src={transactionIntelligence}
//                 alt="EBINUM Transaction Intelligence"
//                 className="w-full rounded-lg shadow-lg"
//               />
//             </div>
//           </div>

//           {/* Screenshot 3 */}
//           <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
//             <div className="p-6 border-b bg-slate-50">
//               <h3 className="text-xl font-bold">Risk Intelligence</h3>
//               <p className="text-slate-600">
//                 Built-in risk intelligence — not bolt-ons.
//               </p>
//             </div>
//             <div className="p-4 bg-slate-100">
//               <img
//                 src={riskIntelligence}
//                 alt="EBINUM Risk Intelligence"
//                 className="w-full rounded-lg shadow-lg"
//               />
//             </div>
//           </div>
//         </div>
//       </section>

//       {/* FEATURES */}
//       <section id="features" className="py-24 px-6">
//         <div className="max-w-7xl mx-auto text-center mb-20">
//           <h2 className="text-4xl md:text-5xl font-bold mb-6">Why EBINUM</h2>
//           <p className="text-xl text-slate-600 max-w-2xl mx-auto">
//             Built for regulated, high-performance payment systems, starting in
//             Europe, expanding globally.
//           </p>
//         </div>

//         <div className="grid md:grid-cols-3 gap-8 max-w-7xl mx-auto">
//           {[
//             {
//               icon: <Zap />,
//               title: "Remove Friction",
//               desc: "Intelligent routing to reduce failures and drop-offs.",
//             },
//             {
//               icon: <Shield />,
//               title: "Reduce Risk",
//               desc: "Real-time intelligence to detect fraud before losses occur.",
//             },
//             {
//               icon: <Globe />,
//               title: "Global-ready",
//               desc: "Designed in Europe, adaptable to emerging markets like Africa.",
//             },
//             {
//               icon: <Code />,
//               title: "Developer-first",
//               desc: "Clean APIs, predictable behavior, no black boxes.",
//             },
//             {
//               icon: <Check />,
//               title: "Transparent Decisions",
//               desc: "Every transaction is explainable and auditable.",
//             },
//             {
//               icon: <Sparkles />,
//               title: "Future-ready",
//               desc: "Payments now, automation and intelligence next.",
//             },
//           ].map((f, i) => (
//             <div
//               key={i}
//               className="p-8 bg-white rounded-2xl border hover:shadow-xl"
//             >
//               <div className="w-12 h-12 bg-blue-600 text-white flex items-center justify-center rounded-xl mb-4">
//                 {f.icon}
//               </div>
//               <h3 className="text-xl font-bold mb-2">{f.title}</h3>
//               <p className="text-slate-600">{f.desc}</p>
//             </div>
//           ))}
//         </div>
//       </section>

//       {/* EARLY ACCESS */}
//       <section id="early-access" className="py-24 px-6 text-center">
//         <div className="max-w-2xl mx-auto">
//           <h2 className="text-4xl font-bold mb-6">Request Early Access</h2>
//           <p className="text-xl text-slate-600 mb-10">
//             Join the private waitlist and help shape EBINUM before public
//             launch.
//           </p>

//           <div className="bg-white p-8 rounded-2xl shadow-xl space-y-5">
//             <input
//               type="email"
//               name="email"
//               value={formData.email}
//               onChange={handleInputChange}
//               placeholder="Email address"
//               className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg"
//               required
//             />
//             <select
//               name="role"
//               value={formData.role}
//               onChange={handleInputChange}
//               className="w-full px-5 py-4 border rounded-xl"
//               required
//             >
//               <option value="">I am a…</option>
//               <option>Merchant / Business owner</option>
//               <option>Developer / Engineer</option>
//               <option>Individual / Other</option>
//             </select>
//             <select
//               name="country"
//               value={formData.country}
//               onChange={handleInputChange}
//               className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg"
//               required
//             >
//               <option value="">Select your country</option>
//               <option value="DE">🇩🇪 Germany</option>
//               <option value="FR">🇫🇷 France</option>
//               <option value="IT">🇮🇹 Italy</option>
//               <option value="ES">🇪🇸 Spain</option>
//               <option value="NL">🇳🇱 Netherlands</option>
//               <option value="BE">🇧🇪 Belgium</option>
//               <option value="AT">🇦🇹 Austria</option>
//               <option value="IE">🇮🇪 Ireland</option>
//               <option value="PT">🇵🇹 Portugal</option>
//               <option value="other">Other</option>
//             </select>

//             <textarea
//               name="message"
//               value={formData.message}
//               onChange={handleInputChange}
//               placeholder="Tell us about your payment needs (optional)"
//               rows={3}
//               className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg resize-none"
//             />
//             {submitStatus.type && (
//               <div
//                 className={`p-4 rounded-xl ${
//                   submitStatus.type === "success"
//                     ? "bg-green-50 text-green-700 border border-green-200"
//                     : "bg-red-50 text-red-700 border border-red-200"
//                 }`}
//               >
//                 {submitStatus.message}
//               </div>
//             )}
//             <button
//               onClick={handleSubmit}
//               disabled={isSubmitting}
//               className={`w-full py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold cursor-pointer ${
//                 isSubmitting
//                   ? "opacity-50 cursor-not-allowed"
//                   : "hover:scale-105"
//               }`}
//             >
//               {isSubmitting ? "Submitting..." : "Join the Early Access List"}
//             </button>
//           </div>

//           <p className="mt-6 text-sm text-slate-500">
//             No spam. We respect your privacy. Early access is invite-only.
//           </p>
//         </div>
//       </section>

//       {/* FOOTER */}
//       <footer className="bg-slate-900 text-slate-400 py-12 text-center">
//         <div className="text-white font-bold text-xl mb-4">EBINUM</div>
//         <p className="text-sm">
//           © 2025 EBINUM. Built for the next generation of global payments.
//         </p>
//       </footer>
//     </div>
//   );
// };

// export default LandingPage;

import { useState, useEffect } from "react";
import {
  Shield,
  Zap,
  Globe,
  Code,
  Check,
  Menu,
  X,
  Sparkles,
  TrendingUp,
  Lock,
} from "lucide-react";
import axios from "axios";
import transactionView from "@/assets/transactions.png";
import transactionIntelligence from "@/assets/transaction-intelli.png";
import riskIntelligence from "@/assets/risk-intelli.png";

const LandingPage = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const [formData, setFormData] = useState({
    email: "",
    role: "",
    country: "",
    message: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<{
    type: "success" | "error" | null;
    message: string;
  }>({ type: null, message: "" });

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const MERCHANT_URL = import.meta.env.VITE_MERCHANT_URL;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus({ type: null, message: "" });

    try {
      const response = await axios.post(
        `${MERCHANT_URL}/v1/early-access`,
        formData,
        {
          headers: { "Content-Type": "application/json" },
        },
      );

      setSubmitStatus({
        type: "success",
        message: response.data.message,
      });
      setFormData({ email: "", role: "", country: "", message: "" });
    } catch (error: any) {
      setSubmitStatus({
        type: "error",
        message:
          error.response?.data?.error ||
          "Something went wrong. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-linear-to-br from-slate-50 via-white to-blue-50">
      {/* Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-blue-400 rounded-full blur-3xl opacity-10 animate-pulse" />
        <div className="absolute top-40 right-10 w-72 h-72 bg-purple-400 rounded-full blur-3xl opacity-10 animate-pulse delay-1000" />
        <div className="absolute -bottom-20 left-1/2 w-72 h-72 bg-pink-400 rounded-full blur-3xl opacity-10 animate-pulse delay-2000" />
      </div>

      {/* NAV */}
      <nav
        className={`fixed top-0 w-full z-50 transition-all duration-300 ${
          scrolled ? "bg-white/90 backdrop-blur-xl shadow-lg" : "bg-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          {/* LOGO (SVG from /public) */}
          <div className="flex items-center">
            <img src="/ebinum-logo.svg" alt="EBINUM" className="h-8 md:h-9" />
          </div>

          <div className="hidden md:flex items-center space-x-8">
            <a href="#features" className="text-slate-700 hover:text-blue-600">
              Features
            </a>
            <a href="#preview" className="text-slate-700 hover:text-blue-600">
              Preview
            </a>
            <a
              href="#early-access"
              className="px-6 py-2.5 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-full"
            >
              Get Early Access
            </a>
          </div>

          <button
            className="md:hidden p-2"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>

        {/* Mobile menu (simple) */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-white/95 backdrop-blur-xl border-t">
            <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col gap-4">
              <a
                href="#features"
                className="text-slate-700 hover:text-blue-600"
                onClick={() => setMobileMenuOpen(false)}
              >
                Features
              </a>
              <a
                href="#preview"
                className="text-slate-700 hover:text-blue-600"
                onClick={() => setMobileMenuOpen(false)}
              >
                Preview
              </a>
              <a
                href="#early-access"
                className="inline-flex justify-center px-6 py-3 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-full"
                onClick={() => setMobileMenuOpen(false)}
              >
                Get Early Access
              </a>
            </div>
          </div>
        )}
      </nav>

      {/* HERO */}
      <section className="pt-32 pb-24 px-6 text-center">
        <div className="max-w-5xl mx-auto">
          {/* Optional brand mark above hero */}
          <img
            src="/ebinum-favicon.svg"
            alt="EBINUM mark"
            className="h-14 mx-auto mb-6"
          />

          <div className="inline-flex items-center space-x-2 bg-blue-50 text-blue-600 px-5 py-2.5 rounded-full mb-8 border">
            <Sparkles className="w-4 h-4" />
            <span>Beyond payments into intelligence</span>
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold mb-8">
            Payments that do more than
            <br />
            <span className="bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
              move money
            </span>
          </h1>

          <p className="text-xl md:text-2xl text-slate-600 mb-12 max-w-3xl mx-auto">
            EBINUM is building a payment intelligence network for Europe's most
            complex payment environments — designed to help merchants
            understand, optimize, and protect every transaction.
          </p>

          <button
            onClick={() =>
              document
                .getElementById("early-access")
                ?.scrollIntoView({ behavior: "smooth" })
            }
            className="px-8 py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-full text-lg font-semibold"
          >
            Request Early Access
          </button>

          <div className="mt-10 flex justify-center space-x-8 text-sm text-slate-500">
            <div className="flex items-center space-x-2">
              <Lock className="w-4 h-4" />
              <span>Invite-only access</span>
            </div>
            <div className="flex items-center space-x-2">
              <TrendingUp className="w-4 h-4" />
              <span>Launching in Europe</span>
            </div>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section className="py-12 bg-linear-to-r from-blue-600 via-purple-600 to-pink-600 text-white">
        <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-8 text-center">
          <div>
            <div className="text-4xl font-bold">99.9%</div>
            <div className="text-blue-100">Uptime Target</div>
          </div>
          <div>
            <div className="text-4xl font-bold">&lt;200ms</div>
            <div className="text-purple-100">Response Time</div>
          </div>
          <div>
            <div className="text-4xl font-bold">EU → Global</div>
            <div className="text-pink-100">Expansion Strategy</div>
          </div>
        </div>
      </section>

      {/* PRODUCT PREVIEW */}
      <section id="preview" className="py-24 px-6 bg-slate-50">
        <div className="max-w-7xl mx-auto text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">
            See EBINUM in Action
          </h2>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">
            A glimpse into the platform that's redefining payment infrastructure
          </p>
        </div>

        <div className="max-w-6xl mx-auto space-y-12">
          {/* Screenshot 1 */}
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="p-6 border-b bg-slate-50">
              <h3 className="text-xl font-bold">Transaction View</h3>
              <p className="text-slate-600">Every transaction, occurred</p>
            </div>
            <div className="p-4 bg-slate-100">
              <img
                src={transactionView}
                alt="EBINUM Transaction View"
                className="w-full rounded-lg shadow-lg"
              />
            </div>
          </div>

          {/* Screenshot 2 */}
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="p-6 border-b bg-slate-50">
              <h3 className="text-xl font-bold">Transaction Intelligence</h3>
              <p className="text-slate-600">Every payment, fully understood.</p>
            </div>
            <div className="p-4 bg-slate-100">
              <img
                src={transactionIntelligence}
                alt="EBINUM Transaction Intelligence"
                className="w-full rounded-lg shadow-lg"
              />
            </div>
          </div>

          {/* Screenshot 3 */}
          <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
            <div className="p-6 border-b bg-slate-50">
              <h3 className="text-xl font-bold">Risk Intelligence</h3>
              <p className="text-slate-600">
                Built-in risk intelligence — not bolt-ons.
              </p>
            </div>
            <div className="p-4 bg-slate-100">
              <img
                src={riskIntelligence}
                alt="EBINUM Risk Intelligence"
                className="w-full rounded-lg shadow-lg"
              />
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-7xl mx-auto text-center mb-20">
          <h2 className="text-4xl md:text-5xl font-bold mb-6">Why EBINUM</h2>
          <p className="text-xl text-slate-600 max-w-2xl mx-auto">
            Built for regulated, high-performance payment systems, starting in
            Europe, expanding globally.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 max-w-7xl mx-auto">
          {[
            {
              icon: <Zap />,
              title: "Remove Friction",
              desc: "Intelligent routing to reduce failures and drop-offs.",
            },
            {
              icon: <Shield />,
              title: "Reduce Risk",
              desc: "Real-time intelligence to detect fraud before losses occur.",
            },
            {
              icon: <Globe />,
              title: "Global-ready",
              desc: "Designed in Europe, adaptable to emerging markets like Africa.",
            },
            {
              icon: <Code />,
              title: "Developer-first",
              desc: "Clean APIs, predictable behavior, no black boxes.",
            },
            {
              icon: <Check />,
              title: "Transparent Decisions",
              desc: "Every transaction is explainable and auditable.",
            },
            {
              icon: <Sparkles />,
              title: "Future-ready",
              desc: "Payments now, automation and intelligence next.",
            },
          ].map((f, i) => (
            <div
              key={i}
              className="p-8 bg-white rounded-2xl border hover:shadow-xl"
            >
              <div className="w-12 h-12 bg-blue-600 text-white flex items-center justify-center rounded-xl mb-4">
                {f.icon}
              </div>
              <h3 className="text-xl font-bold mb-2">{f.title}</h3>
              <p className="text-slate-600">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* EARLY ACCESS */}
      <section id="early-access" className="py-24 px-6 text-center">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-4xl font-bold mb-6">Request Early Access</h2>
          <p className="text-xl text-slate-600 mb-10">
            Join the private waitlist and help shape EBINUM before public
            launch.
          </p>

          <div className="bg-white p-8 rounded-2xl shadow-xl space-y-5">
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleInputChange}
              placeholder="Email address"
              className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg"
              required
            />
            <select
              name="role"
              value={formData.role}
              onChange={handleInputChange}
              className="w-full px-5 py-4 border rounded-xl"
              required
            >
              <option value="">I am a…</option>
              <option>Merchant / Business owner</option>
              <option>Developer / Engineer</option>
              <option>Individual / Other</option>
            </select>
            <select
              name="country"
              value={formData.country}
              onChange={handleInputChange}
              className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg"
              required
            >
              <option value="">Select your country</option>
              <option value="DE">🇩🇪 Germany</option>
              <option value="FR">🇫🇷 France</option>
              <option value="IT">🇮🇹 Italy</option>
              <option value="ES">🇪🇸 Spain</option>
              <option value="NL">🇳🇱 Netherlands</option>
              <option value="BE">🇧🇪 Belgium</option>
              <option value="AT">🇦🇹 Austria</option>
              <option value="IE">🇮🇪 Ireland</option>
              <option value="PT">🇵🇹 Portugal</option>
              <option value="other">Other</option>
            </select>

            <textarea
              name="message"
              value={formData.message}
              onChange={handleInputChange}
              placeholder="Tell us about your payment needs (optional)"
              rows={3}
              className="w-full px-6 py-4 border-2 border-slate-200 rounded-xl focus:border-blue-500 focus:outline-none transition-colors text-lg resize-none"
            />
            {submitStatus.type && (
              <div
                className={`p-4 rounded-xl ${
                  submitStatus.type === "success"
                    ? "bg-green-50 text-green-700 border border-green-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {submitStatus.message}
              </div>
            )}
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className={`w-full py-4 bg-linear-to-r from-blue-600 to-purple-600 text-white rounded-xl font-semibold cursor-pointer ${
                isSubmitting
                  ? "opacity-50 cursor-not-allowed"
                  : "hover:scale-105"
              }`}
            >
              {isSubmitting ? "Submitting..." : "Join the Early Access List"}
            </button>
          </div>

          <p className="mt-6 text-sm text-slate-500">
            No spam. We respect your privacy. Early access is invite-only.
          </p>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-slate-900 text-slate-400 py-12 text-center">
        <div className="text-white font-bold text-xl mb-4">EBINUM</div>
        <p className="text-sm">
          © 2025 EBINUM. Built for the next generation of global payments.
        </p>
      </footer>
    </div>
  );
};

export default LandingPage;
