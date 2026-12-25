import React from "react";
import { useContext } from "react";
import { UserContext } from "../../context/UserContext.jsx";

function BasicInfoForm({ formData, onChange, onSave }) {
  const { user } = useContext(UserContext);

  return (
    <div className="w-full text-foreground">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Basic Info</h1>
        <p className="text-muted-foreground">You can manage your details here.</p>
      </div>

      <div className="space-y-10">
        <section>
          <h2 className="text-xl font-semibold mb-6 text-foreground">
            Basic Details
          </h2>
          <div className="bg-card border border-border rounded-xl p-6 space-y-6">
            <div className="flex items-center gap-6">
              <div className="relative">
                {user.avatar && !user.avatar.includes("placehold") ? (
                  <img src={user.avatar} alt="" className="w-24 h-24 rounded-full object-cover" />
                ) : (
                  <div aria-hidden="true" className="flex size-24 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-hover text-primary-foreground text-3xl font-bold">
                    {(user.username || "?").slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="flex-1">
                <p className="text-sm text-muted-foreground mb-2">
                  LCC DSA ID:{" "}
                  <span className="text-brand font-medium ml-2">
                    {user?.username || "Not set"}
                  </span>
                </p>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <label htmlFor="info-firstName" className="block text-sm font-medium mb-2">
                      First Name <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="text"
                      id="info-firstName"
                      name="firstName"
                      value={formData.firstName}
                      onChange={onChange}
                      className="w-full bg-muted border border-border rounded-lg px-4 py-2 focus:outline-none focus:border-brand"
                      placeholder="John"
                    />
                  </div>
                  <div className="flex-1">
                    <label htmlFor="info-lastName" className="block text-sm font-medium mb-2">
                      Last Name
                    </label>
                    <input
                      type="text"
                      id="info-lastName"
                      name="lastName"
                      value={formData.lastName}
                      onChange={onChange}
                      className="w-full bg-muted border border-border rounded-lg px-4 py-2 focus:outline-none focus:border-brand"
                      placeholder="Doe"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="info-email" className="block text-sm font-medium mb-2">Email</label>
              <input
                type="email"
                id="info-email"
                name="email"
                value={user?.email || ""}
                readOnly
                className="w-full bg-muted border border-border rounded-lg px-4 py-2 text-subtle-foreground cursor-not-allowed"
              />
            </div>

            <div>
              <label htmlFor="info-bio" className="block text-sm font-medium mb-2">
                Bio (Max 200 Characters)
              </label>
              <textarea
                id="info-bio"
                name="bio"
                value={formData.bio}
                onChange={onChange}
                maxLength={200}
                className="w-full bg-muted border border-border rounded-lg px-4 py-2 h-24 resize-none focus:outline-none focus:border-brand"
                placeholder="Tell us about yourself..."
              />
            </div>

            <div>
              <label htmlFor="info-country" className="block text-sm font-medium mb-2">
                Country <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <select
                  id="info-country"
                  name="country"
                  value={formData.country}
                  onChange={onChange}
                  className="w-full bg-muted border border-border rounded-lg px-4 py-2 appearance-none focus:outline-none focus:border-brand"
                >
                  <option value="">Select country</option>
                  <option value="India">India</option>
                  <option value="United States">United States</option>
                  <option value="United Kingdom">United Kingdom</option>
                  <option value="Canada">Canada</option>
                  <option value="Australia">Australia</option>
                  <option value="Germany">Germany</option>
                  <option value="Other">Other</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-muted-foreground">
                  <svg
                    className="fill-current h-4 w-4"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                  >
                    <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                  </svg>
                </div>
              </div>
            </div>

          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-6 text-foreground">
            Educational Details
          </h2>
          <div className="bg-card border border-border rounded-xl p-6 space-y-6">
            <div>
              <label htmlFor="info-college" className="block text-sm font-medium mb-2">
                School / College / University{" "}
                <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                id="info-college"
                name="college"
                value={formData.college}
                onChange={onChange}
                className="w-full bg-muted border border-border rounded-lg px-4 py-2 focus:outline-none focus:border-brand"
                placeholder="e.g. Rishihood University"
              />
            </div>

            <div>
              <label htmlFor="info-degree" className="block text-sm font-medium mb-2">
                Degree <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <select
                  id="info-degree"
                  name="degree"
                  value={formData.degree}
                  onChange={onChange}
                  className="w-full bg-muted border border-border rounded-lg px-4 py-2 appearance-none focus:outline-none focus:border-brand"
                >
                  <option value="">Select degree</option>
                  <option value="Bachelor of Technology">
                    Bachelor of Technology
                  </option>
                  <option value="Bachelor of Science">
                    Bachelor of Science
                  </option>
                  <option value="Bachelor of Engineering">
                    Bachelor of Engineering
                  </option>
                  <option value="Master of Technology">
                    Master of Technology
                  </option>
                  <option value="Master of Science">Master of Science</option>
                  <option value="PhD">PhD</option>
                  <option value="Other">Other</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-muted-foreground">
                  <svg
                    className="fill-current h-4 w-4"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                  >
                    <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                  </svg>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="info-branch" className="block text-sm font-medium mb-2">
                Branch <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <select
                  id="info-branch"
                  name="branch"
                  value={formData.branch}
                  onChange={onChange}
                  className="w-full bg-muted border border-border rounded-lg px-4 py-2 appearance-none focus:outline-none focus:border-brand"
                >
                  <option value="">Select branch</option>
                  <option value="Computer Science">Computer Science</option>
                  <option value="Information Technology">
                    Information Technology
                  </option>
                  <option value="Electronics & Communication">
                    Electronics &amp; Communication
                  </option>
                  <option value="Mechanical Engineering">
                    Mechanical Engineering
                  </option>
                  <option value="Civil Engineering">Civil Engineering</option>
                  <option value="Other">Other</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-muted-foreground">
                  <svg
                    className="fill-current h-4 w-4"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                  >
                    <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                  </svg>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="info-graduationYear" className="block text-sm font-medium mb-2">
                Year of Graduation <span className="text-destructive">*</span>
              </label>
              <div className="relative">
                <select
                  id="info-graduationYear"
                  name="graduationYear"
                  value={formData.graduationYear}
                  onChange={onChange}
                  className="w-full bg-muted border border-border rounded-lg px-4 py-2 appearance-none focus:outline-none focus:border-brand"
                >
                  <option value="">Select year</option>
                  {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-muted-foreground">
                  <svg
                    className="fill-current h-4 w-4"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                  >
                    <path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            onClick={onSave}
            className="px-6 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground font-semibold rounded-lg transition-colors"
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

export default BasicInfoForm;
