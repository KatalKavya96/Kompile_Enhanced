import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getRoom, leaveRoom } from "../../../api/rooms.api.js";
import { toast } from "react-hot-toast";
import Community from "../community/Community.jsx";
import RoomContest from "./RoomContest.jsx";
import { Copy, CopyCheck, ArrowLeft, LogOut } from "lucide-react";
import StudentName from "../../milestones/StudentName";

function RoomSpace() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const [roomDetail, setRoomDetail] = useState(null);
  const currentRoom = roomDetail?.room._id === roomId ? roomDetail : null;
  const room = currentRoom?.room;
  const admins = currentRoom?.members.filter(({ role }) => role === "admin") ?? [];
  const [activeTabs, setActiveTabs] = useState("leaderboard");
  const [copied, setCopied] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getRoom(roomId, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted) setRoomDetail(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) toast.error("Failed to fetch room");
      });
    return () => controller.abort();
  }, [roomId, activeTabs]);

  const tabs = [
    { key: "leaderboard", label: "Leaderboard" },
    { key: "Contest", label: "Contest" },
  ];

  const handleCopy = async (text) => {
    await navigator.clipboard.writeText(text);

    setCopied(true);

    setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  const handleLeaveRoom = async () => {
    if (!window.confirm("Are you sure you want to leave this room?")) return;
    setIsLeaving(true);
    try {
      await leaveRoom(roomId);
      toast.success("Left the room");
      navigate("/workspace/room");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to leave room");
    } finally {
      setIsLeaving(false);
    }
  };

  return (
    <>
      <div className="flex justify-between max-sm:gap-2">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors mb-6 group"
        >
          <ArrowLeft
            size={18}
            className="group-hover:-translate-x-0.5 transition-transform"
          />
          <span className="text-sm font-medium">Back</span>
        </button>

        <button
          onClick={handleLeaveRoom}
          disabled={isLeaving}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-destructive border border-destructive/30 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/60 disabled:opacity-50 transition-all cursor-pointer"
        >
          <LogOut size={15} />
          {isLeaving ? "Leaving…" : "Exit Room"}
        </button>
      </div>
      <div className="flex justify-between max-sm:flex-wrap max-sm:gap-2">
        <div className="mb-6">
          <h1 className="text-3xl font-extrabold tracking-tight max-sm:break-all max-sm:text-2xl">{room?.name}</h1>
          {admins.length > 0 && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-foreground/85">
              {admins.map(({ userId, username, milestone }) => (
                <StudentName key={userId} name={username} level={milestone} />
              ))}
              <span className=" rounded bg-brand/10 px-2 py-0.5 font-medium text-brand">
                {admins.length === 1 ? "Admin" : "Admins"}
              </span>
            </p>
          )}
        </div>
        <span className="flex items-center gap-2">
          Invite Code :{" "}
          <span className="text-brand">{room?.inviteCode}</span>
          <button aria-label="Copy invite code" onClick={() => handleCopy(room?.inviteCode)}>
            {copied ? (
              <CopyCheck size={20} className="text-success" />
            ) : (
              <Copy size={20} className="text-muted-foreground hover:text-foreground" />
            )}
          </button>
        </span>
      </div>
      <div className="flex gap-2 max-sm:mt-3">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setActiveTabs(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              activeTabs === key
                ? "bg-primary text-primary-foreground"
                : "bg-card border border-border text-muted-foreground hover:border-input hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTabs === "leaderboard" && <Community roomId={roomId} />}
      {activeTabs === "Contest" && (
        <RoomContest key={roomId} roomId={roomId} roomDetail={currentRoom}
          onPermissionChange={({ userId, canCreateContests }) => setRoomDetail((current) =>
            current?.room._id === roomId ? {
              ...current,
              members: current.members.map((member) => member.userId === userId
                ? { ...member, canCreateContests }
                : member),
            } : current,
          )} />
      )}
    </>
  );
}

export default RoomSpace;
