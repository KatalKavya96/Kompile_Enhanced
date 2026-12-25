import PageShell from "../PageShell.jsx";
import Navbar from "../Navbar.jsx";
import { useContext, useState, useEffect } from "react";
import DataInputCard from "./DataInputCard.jsx";
import { UserContext } from "../../context/UserContext.jsx";
import { ArrowBigLeft, User, LayoutGrid } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import BasicInfoForm from "./BasicInfoForm.jsx";
import { getBasicInfo, updateBasicInfo } from "../../api/auth.api.js";
import { syncAll } from "../../api/platformApi.js";
import { toast } from "react-hot-toast";

const getPlatformKey = (platformName) => {
  const map = {
    leetcode: "leetcode",
    codeforces: "codeforces",
  };
  return map[platformName.toLowerCase()] || platformName.toLowerCase();
};

function UserData() {
  const { user, setUser } = useContext(UserContext);
  const location = useLocation();
  const [activeTab, setActiveTab] = useState("basicInfo");
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    bio: "",
    country: "",
    college: "",
    degree: "",
    branch: "",
    graduationYear: "",
  });

  // Auto-switch to platforms tab when ?tab=platforms is in the URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("tab") === "platforms") {
      setActiveTab("platforms");
    }
  }, [location.search]);

  useEffect(() => {
    fetchBasicInfo();
  }, []);
  const platforms = [
    {
      name: "LeetCode",
      logo: "/assets/platformLogos/leetcode-logo.png",
      link: "https://leetcode.com/u/",
      placeholder: "johndoe",
    },
    {
      name: "CodeForces",
      logo: "/assets/platformLogos/codeforces-logo.png",
      link: "https://codeforces.com/profile/",
      placeholder: "johndoe",
    },
  ];

  const fetchBasicInfo = async () => {
    try {
      const response = await getBasicInfo();
      const user = response.data.user;
      const names = (user.fullname || "").split(" ");

      const leetcodeUsername =
        user.connectedPlatforms?.find((item) => item.platform === "leetcode")
          ?.username || "";

      const codeforcesUsername =
        user.connectedPlatforms?.find((item) => item.platform === "codeforces")
          ?.username || "";

      setFormData({
        firstName: names[0] || "",
        lastName: names.slice(1).join(" "),
        bio: user.bio || "",
        country: user.country || "",
        college: user.education?.institution || "",
        degree: user.education?.degree || "",
        branch: user.education?.branch || "",
        graduationYear: user.education?.graduationYear || "",
        leetcodeusername: leetcodeUsername,
        codeforcesusername: codeforcesUsername,
      });
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to fetch user data");
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (platform) => {
    try {
      const response = await updateBasicInfo(formData);

      setUser((prevUser) => ({
        ...prevUser,
        fullname: response.data.user.fullname,
        bio: response.data.user.bio,
        country: response.data.user.country,
        education: response.data.user.education,
        connectedPlatforms: response.data.user.connectedPlatforms,
      }));

      toast.success(
        platform?.name
          ? `${platform.name} updated successfully`
          : "Basic info updated successfully",
      );

      const syncToast = toast.loading("Syncing profiles...");
      try {
        const result = await syncAll();
        if (result.data?.failed) toast.error(result.message, { id: syncToast });
        else toast.success("Profiles synced!", { id: syncToast });
      } catch {
        toast.error("Sync failed — try again from your profile", {
          id: syncToast,
        });
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update");
    }
  };

  return (
    <>
      <Navbar />
      <PageShell>
        <div className="w-full min-h-screen pt-[112px] pb-16 px-4 md:px-10 max-w-[1400px] mx-auto text-foreground flex gap-12 items-start self-start max-md:flex-col max-md:gap-4">
          <div className="w-64 shrink-0 flex flex-col gap-2 max-md:w-full">
            <NavLink
              to={`/workspace/profile/${user?.username ?? ""}`}
              className="mb-4 -ml-1 w-fit"
              aria-label="Back to profile"
            >
              <ArrowBigLeft className="h-10 w-10 text-brand hover:bg-brand/20 rounded-full p-1 transition" />
            </NavLink>

            <button
              onClick={() => setActiveTab("basicInfo")}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeTab === "basicInfo" ? "bg-brand/10 text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              <User size={18} />
              Basic Info
            </button>
            <button
              onClick={() => setActiveTab("platforms")}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeTab === "platforms" ? "bg-brand/10 text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              <LayoutGrid size={18} />
              Platforms
            </button>
          </div>

          <div className="flex-1 max-md:w-full max-md:min-w-0">
            {activeTab === "basicInfo" ? (
              <BasicInfoForm
                formData={formData}
                onChange={handleInputChange}
                onSave={handleSubmit}
              />
            ) : (
              <div>
                <div className="mb-10">
                  <h1 className="text-3xl font-extrabold tracking-tight mb-2 max-sm:text-2xl">Platforms</h1>
                  <p className="text-muted-foreground">
                    You can update and verify your platform details here.
                  </p>
                </div>

                <div className="space-y-10">
                  <section>
                    <h2 className="text-xl font-semibold mb-4 text-foreground">
                      Problem Solving
                    </h2>
                    <div className="space-y-4">
                      {platforms.map((platform) => (
                        <DataInputCard
                          key={platform.name}
                          logo={platform.logo}
                          name={platform.name}
                          inputName={getPlatformKey(platform.name) + "username"}
                          link={platform.link}
                          placeholder={platform.placeholder}
                          value={
                            formData[
                              getPlatformKey(platform.name) + "username"
                            ] || ""
                          }
                          onChange={handleInputChange}
                          onSubmit={() => handleSubmit(platform)}
                          showInput={true}
                          buttonText="Submit"
                        />
                      ))}
                    </div>
                  </section>

                  <div className="flex justify-end mt-10">
                    <button
                      onClick={handleSubmit}
                      className="px-6 py-2.5 bg-primary hover:bg-primary-hover text-primary-foreground font-semibold rounded-lg transition-colors"
                    >
                      Save Changes
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </PageShell>
    </>
  );
}

export default UserData;
