import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../api/client";
import {
  ArrowRight,
  Building2,
  CheckCircle,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [activeCountries, setActiveCountries] = useState<any[]>([]);
  const navigate = useNavigate();
  useEffect(() => {
    const fetchCountries = async () => {
      try {
        const countries = await api.getActiveCountries();
        console.log(countries);
        setActiveCountries(countries);
      } catch (err: any) {
        console.error("Failed to fetch countries", err);
      }
    };

    fetchCountries();
  }, []);

  const [formData, setFormData] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    businessName: "",
    country: "",
  });
  // const navigate = useNavigate();

  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };
  const handleSubmit = async () => {
    setLoading(true);
    try {
      if (isLogin) {
        const res = await api.login(formData.email, formData.password);
        localStorage.setItem("access_token", res.data.data.accessToken);
        localStorage.setItem("user", JSON.stringify(res.data.data.user));

        // window.dispatchEvent(new Event("auth-change"));

        toast.success("Login successful!");

        // window.location.href = "/dashboard";
        navigate("/dashboard");
      } else {
        if (formData.password !== formData.confirmPassword) {
          toast.error("Passwords do not match");
          return;
        }
        await api.register({
          email: formData.email,
          password: formData.password,
          role: "MERCHANT",
          businessName: formData.businessName,
          country: formData.country,
        });
        toast.success("Registration successful! Please login.");
        setIsLogin(true);
      }
    } catch (err: any) {
      // toast.error(err.message || "Authentication failed");
      console.error("Full error object:", err);
      console.error("Error response:", err?.response);

      // Try multiple paths to get the error message
      let errorMessage = "An unexpected error occurred";

      if (err?.response?.data?.error) {
        errorMessage = err.response.data.error;
      } else if (err?.response?.data?.message) {
        errorMessage = err.response.data.message;
      } else if (err?.message) {
        errorMessage = err.message;
      } else if (isLogin) {
        errorMessage =
          "Login failed. Please check your credentials and try again.";
      } else {
        errorMessage =
          "Registration failed. Please check your details and try again.";
      }

      // Map common backend errors to user-friendly messages
      const errorMap: Record<string, string> = {
        "Invalid credentials":
          "Email or password is incorrect. Please try again.",
        "Email already registered":
          "This email is already in use. Please login or use a different email.",
        "Too many login attempts":
          "Too many failed attempts. Please try again in 15 minutes.",
        "User profile not found": "Account error. Please contact support.",
        "Invalid 2FA code":
          "The two-factor authentication code is invalid or expired.",
        "Business name required for merchants":
          "Please enter your business name to continue.",
      };

      // Replace with user-friendly version if available
      const friendlyMessage = errorMap[errorMessage] || errorMessage;

      // Show error with custom styling and longer duration
      toast.error(friendlyMessage, {
        duration: 6000, // 6 seconds
        style: {
          background: "#FEE2E2",
          color: "#991B1B",
          border: "1px solid #FCA5A5",
          padding: "16px",
          borderRadius: "8px",
          fontSize: "14px",
          maxWidth: "500px",
        },
        icon: "❌",
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => setIsLogin(!isLogin);

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 via-indigo-50 to-purple-50 flex items-center justify-center p-4">
      <div className="w-full max-w-6xl grid md:grid-cols-2 gap-8 items-center">
        {/* Left Side - Branding */}
        <div className="hidden md:block">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 bg-linear-to-br from-blue-600 to-indigo-600 rounded-2xl flex items-center justify-center shadow-lg">
                <CreditCard className="w-8 h-8 text-white" />
              </div>
              <div>
                <h1 className="text-4xl font-bold text-gray-900">EBINUM</h1>
                <p className="text-gray-600">
                  Beyond Payment, Into Intelligence
                </p>
              </div>
            </div>
            <div className="space-y-4 mt-12">
              <Feature icon={<CheckCircle />} text="Accept payments globally" />
              <Feature
                icon={<CheckCircle />}
                text="Real-time analytics dashboard"
              />
              <Feature
                icon={<CheckCircle />}
                text="Advanced fraud protection"
              />
              <Feature icon={<CheckCircle />} text="Dynamic Trust profile" />
            </div>
            <div className="mt-12 p-6 bg-white bg-opacity-60 backdrop-blur-sm rounded-2xl border border-white shadow-xl">
              <p className="text-gray-700 italic mb-2">
                "EBINUM transformed how we handle transactions. Setup was
                seamless and the dashboard is incredibly intuitive."
              </p>
              <p className="text-sm text-gray-600 font-semibold">
                — Sarah Johnson, CEO of TechCorp
              </p>
            </div>
          </div>
        </div>

        {/* Right Side - Auth Form */}
        <div className="bg-white rounded-3xl shadow-2xl p-8 md:p-12">
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-gray-900 mb-2">
              {isLogin ? "Welcome back" : "Get started"}
            </h2>
            <p className="text-gray-600">
              {isLogin
                ? "Sign in to access your merchant dashboard"
                : "Create your merchant account in minutes"}
            </p>
          </div>
          <div className="space-y-5">
            {/* Email */}
            <InputField
              label="Email Address"
              icon={<Mail />}
              type="email"
              value={formData.email}
              onChange={(v: any) => handleChange("email", v)}
              disabled={loading}
              placeholder="you@company.com"
            />
            {/* Business Name */}
            {!isLogin && (
              <>
                {/* Country Select */}
                <select
                  name="country"
                  required
                  value={formData.country || ""}
                  onChange={(e) => handleChange("country", e.target.value)}
                  className="w-full pl-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                >
                  <option value="">Select your country</option>
                  {activeCountries.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.flag} {country.name} ({country.currencySymbol}{" "}
                      {country.currency})
                    </option>
                  ))}
                </select>

                <InputField
                  label="Business Name"
                  icon={<Building2 />}
                  type="text"
                  value={formData.businessName}
                  onChange={(v: any) => handleChange("businessName", v)}
                  disabled={loading}
                  placeholder="Your Company Inc."
                />
              </>
            )}
            {/* Password */}
            <InputField
              label="Password"
              icon={<Lock />}
              type={showPassword ? "text" : "password"}
              value={formData.password}
              onChange={(v: any) => handleChange("password", v)}
              disabled={loading}
              placeholder={
                isLogin ? "Enter your password" : "Min. 8 characters"
              }
              showToggle={true}
              show={showPassword}
              onToggle={() => setShowPassword(!showPassword)}
            />
            {/* Confirm Password */}
            {!isLogin && (
              <InputField
                label="Confirm Password"
                icon={<Lock />}
                type={showConfirmPassword ? "text" : "password"}
                value={formData.confirmPassword}
                onChange={(v: any) => handleChange("confirmPassword", v)}
                disabled={loading}
                placeholder="Confirm your password"
                showToggle={true}
                show={showConfirmPassword}
                onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
              />
            )}
            {/* Forgot Password */}
            {isLogin && (
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                  disabled={loading}
                >
                  Forgot password?
                </button>
              </div>
            )}
            {/* Submit Button */}
            <button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full bg-linear-to-r from-blue-600 to-indigo-600 text-white py-3.5 rounded-xl font-semibold hover:from-blue-700 hover:to-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg hover:shadow-xl cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  {isLogin ? "Signing in..." : "Creating account..."}
                </>
              ) : (
                <>
                  {isLogin ? "Sign in" : "Create account"}
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
            {/* Terms */}
            {!isLogin && (
              <p className="text-xs text-gray-600 text-center">
                By creating an account, you agree to our{" "}
                <a href="#" className="text-blue-600 hover:underline">
                  Terms of Service
                </a>{" "}
                and{" "}
                <a href="#" className="text-blue-600 hover:underline">
                  Privacy Policy
                </a>
              </p>
            )}
          </div>

          {/* Toggle Auth Mode */}
          <div className="mt-8 pt-8 border-t border-gray-200 ">
            <p className="text-center text-gray-600">
              {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
              <button
                onClick={toggleMode}
                className="text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                disabled={loading}
              >
                {isLogin ? "Sign up" : "Sign in"}
              </button>
            </p>
          </div>

          {/* Mobile Branding */}
          <div className="md:hidden mt-8 text-center">
            <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
              <Lock className="w-4 h-4" />
              <span>Secured by EBINUM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// InputField reusable component
const InputField = ({
  label,
  icon,
  type,
  value,
  onChange,
  disabled,
  placeholder,
  showToggle,
  show,
  onToggle,
}: any) => (
  <div>
    <label className="block text-sm font-medium text-gray-700 mb-2">
      {label}
    </label>
    <div className="relative">
      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
        {icon}
      </div>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full pl-12 pr-12 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
      />
      {showToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="absolute inset-y-0 right-0 pr-4 flex items-center"
          disabled={disabled}
        >
          {show ? (
            <EyeOff className="w-5 h-5 text-gray-400 hover:text-gray-600" />
          ) : (
            <Eye className="w-5 h-5 text-gray-400 hover:text-gray-600" />
          )}
        </button>
      )}
    </div>
  </div>
);

const Feature = ({ icon, text }: any) => (
  <div className="flex items-center gap-3">
    <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center text-green-600 shrink-0">
      {icon}
    </div>
    <p className="text-gray-700 font-medium">{text}</p>
  </div>
);

export default LoginPage;
