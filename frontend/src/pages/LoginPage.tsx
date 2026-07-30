import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import api from "../api/client";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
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
    if (typeof window !== "undefined") {
      const fetchCountries = async () => {
        try {
          const countries = await api.getActiveCountries();
          setActiveCountries(countries);
        } catch (err) {
          console.error("Failed to fetch countries", err);
        }
      };
      fetchCountries();
    }
  }, []);

  const [formData, setFormData] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    businessName: "",
    country: "",
  });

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

        toast.success("Login successful!");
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
      console.error("Full error object:", err);
      console.error("Error response:", err?.response);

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

      toast.error(errorMessage, { duration: 4000 });
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => setIsLogin(!isLogin);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-6xl grid md:grid-cols-2 gap-10 lg:gap-16 items-center">
        {/* Left Side - Branding */}
        <div className="hidden md:block">
          <div className="space-y-8">
            <div className="flex items-center gap-3.5">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground font-display text-xl font-bold shadow-[0_8px_24px_-8px_oklch(0.32_0.07_165/0.55)]">
                E
              </div>
              <div>
                <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">
                  EBINUM
                </h1>
                <p className="text-sm text-muted-foreground">
                  Beyond payments, into intelligence
                </p>
              </div>
            </div>

            <div className="space-y-3.5">
              <Feature text="Accept payments globally, in the currencies your customers use" />
              <Feature text="Real-time analytics that show you what's actually happening" />
              <Feature text="Fraud protection tuned to your risk tolerance, not a blanket rule" />
              <Feature text="A trust profile that grows with your transaction history" />
            </div>

            <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
              <p className="text-[15px] leading-relaxed text-foreground/90">
                "EBINUM transformed how we handle transactions. Setup was
                seamless and the dashboard is incredibly intuitive."
              </p>
              <div className="mt-4 flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-accent text-accent-foreground text-xs font-bold">
                  SJ
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Sarah Johnson
                  </p>
                  <p className="text-xs text-muted-foreground">CEO, TechCorp</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side - Auth Form */}
        <div className="rounded-3xl border border-border bg-card p-8 md:p-11 shadow-[0_20px_60px_-30px_rgba(20,40,35,0.35)]">
          <div className="mb-8">
            <h2 className="font-display text-[26px] font-bold tracking-tight text-foreground mb-1.5">
              {isLogin ? "Welcome back" : "Get started"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isLogin
                ? "Sign in to access your merchant dashboard"
                : "Create your merchant account in minutes"}
            </p>
          </div>

          <div className="space-y-4">
            <InputField
              label="Email address"
              icon={<Mail className="h-4.5 w-4.5" />}
              type="email"
              value={formData.email}
              onChange={(v: any) => handleChange("email", v)}
              disabled={loading}
              placeholder="you@company.com"
            />

            {!isLogin && (
              <>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1.5">
                    Country
                  </label>
                  <select
                    name="country"
                    required
                    value={formData.country || ""}
                    onChange={(e) => handleChange("country", e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-input rounded-lg bg-surface text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-all"
                  >
                    <option value="">Select your country</option>
                    {activeCountries.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.flag} {country.name} ({country.currencySymbol}{" "}
                        {country.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <InputField
                  label="Business name"
                  icon={<Building2 className="h-4.5 w-4.5" />}
                  type="text"
                  value={formData.businessName}
                  onChange={(v: any) => handleChange("businessName", v)}
                  disabled={loading}
                  placeholder="Your Company Inc."
                />
              </>
            )}

            <InputField
              label="Password"
              icon={<Lock className="h-4.5 w-4.5" />}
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

            {!isLogin && (
              <InputField
                label="Confirm password"
                icon={<Lock className="h-4.5 w-4.5" />}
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

            {isLogin && (
              <div className="flex items-center justify-end -mt-1">
                <button
                  type="button"
                  className="text-[13px] text-secondary hover:text-primary font-medium transition-colors"
                  disabled={loading}
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={loading}
              className="w-full bg-primary text-primary-foreground py-3 rounded-xl font-semibold text-[15px] hover:bg-primary/92 active:bg-primary/85 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  {isLogin ? "Signing in…" : "Creating account…"}
                </>
              ) : (
                <>
                  {isLogin ? "Sign in" : "Create account"}
                  <ArrowRight className="w-4.5 h-4.5" />
                </>
              )}
            </button>

            {!isLogin && (
              <p className="text-xs text-muted-foreground text-center leading-relaxed">
                By creating an account, you agree to our{" "}
                <a href="#" className="text-secondary hover:underline">
                  Terms of Service
                </a>{" "}
                and{" "}
                <a href="#" className="text-secondary hover:underline">
                  Privacy Policy
                </a>
              </p>
            )}
          </div>

          <div className="mt-8 pt-6 border-t border-border">
            <p className="text-center text-sm text-muted-foreground">
              {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
              <button
                onClick={toggleMode}
                className="text-secondary hover:text-primary font-semibold cursor-pointer transition-colors"
                disabled={loading}
              >
                {isLogin ? "Sign up" : "Sign in"}
              </button>
            </p>
          </div>

          <div className="md:hidden mt-7 text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Secured by EBINUM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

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
    <label className="block text-sm font-medium text-foreground mb-1.5">
      {label}
    </label>
    <div className="relative">
      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted-foreground">
        {icon}
      </div>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full pl-11 pr-11 py-2.5 border border-input rounded-lg bg-surface text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-all disabled:opacity-60"
      />
      {showToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-muted-foreground hover:text-foreground transition-colors"
          disabled={disabled}
        >
          {show ? (
            <EyeOff className="w-4.5 h-4.5" />
          ) : (
            <Eye className="w-4.5 h-4.5" />
          )}
        </button>
      )}
    </div>
  </div>
);

const Feature = ({ text }: { text: string }) => (
  <div className="flex items-center gap-3">
    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
      <CheckCircle2 className="h-4.5 w-4.5" />
    </div>
    <p className="text-[14.5px] text-foreground/85">{text}</p>
  </div>
);

export default LoginPage;
