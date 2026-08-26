import { useMerchant } from "@/context/AuthContext";

export default function ProfilePage() {
  const merchant = useMerchant();
  if (!merchant) throw new Error("Merchant not available");
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-5xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-semibold text-gray-900">Profile</h1>
          <p className="text-sm text-gray-600 mt-1">
            Manage your account information
          </p>
        </div>

        {/* Main Content */}
        <div className="space-y-6">
          {/* Account Information Card */}
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">
                Account information
              </h2>
            </div>
            <div className="p-6 space-y-5">
              {/* Name */}
              <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-b-0">
                <div className="flex-1">
                  <label className="text-sm font-medium text-gray-700">
                    Name
                  </label>
                  <p className="text-sm text-gray-900 mt-1">
                    {merchant.businessName}
                  </p>
                </div>
                <button className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
                  Edit
                </button>
              </div>

              {/* Email */}
              <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-b-0">
                <div className="flex-1">
                  <label className="text-sm font-medium text-gray-700">
                    Email
                  </label>
                  <p className="text-sm text-gray-900 mt-1">{merchant.email}</p>
                </div>
                <button className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
                  Edit
                </button>
              </div>
            </div>
          </div>

          {/* Business Information Card */}
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">
                Business information
              </h2>
            </div>
            <div className="p-6 space-y-5">
              {/* Business Name */}
              <div className="flex items-center justify-between py-3">
                <div className="flex-1">
                  <label className="text-sm font-medium text-gray-700">
                    Business name
                  </label>
                  <p className="text-sm text-gray-900 mt-1">
                    {merchant.businessName || (
                      <span className="text-gray-400">Not provided</span>
                    )}
                  </p>
                </div>
                <button className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
                  {merchant.businessName ? "Edit" : "Add"}
                </button>
              </div>
              <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-b-0">
                <div className="flex-1">
                  <label className="text-sm font-medium text-gray-700">
                    Business Email
                  </label>
                  <p className="text-sm text-gray-900 mt-1">
                    {merchant.businessEmail}
                  </p>
                </div>
                <button className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
                  Edit
                </button>
              </div>

              {/* Phone */}
              <div className="flex items-center justify-between py-3 border-b border-gray-100 last:border-b-0">
                <div className="flex-1">
                  <label className="text-sm font-medium text-gray-700">
                    {" "}
                    Business Phone Number
                  </label>
                  <p className="text-sm text-gray-900 mt-1">
                    {merchant.businessPhone || (
                      <span className="text-gray-400">Not provided</span>
                    )}
                  </p>
                </div>
                <button className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
                  {merchant.businessPhone ? "Edit" : "Add"}
                </button>
              </div>
            </div>
          </div>

          {/* Security Section */}
          <div className="bg-white rounded-lg border border-gray-200 shadow-sm">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">
                Security
              </h2>
            </div>
            <div className="p-6 space-y-5">
              {/* Password */}
              <div className="flex items-center justify-between py-3">
                <div className="flex-1">
                  <label className="text-sm font-medium text-gray-700">
                    Password
                  </label>
                  <p className="text-sm text-gray-500 mt-1">••••••••</p>
                </div>
                <button className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
                  Change
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
