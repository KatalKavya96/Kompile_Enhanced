import React, { useState } from "react";
import { X } from "lucide-react";
import { createRoom } from "../../../api/rooms.api.js";
import toast from "react-hot-toast";

function CreateRoom({ open, setOpen, onSuccess }) {
  const [formData, setFormData] = useState({ name: "", maxMembers: "5" });
  const [isLoading, setIsLoading] = useState(false);

  if (!open) return null;

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error("Room name is required");
      return;
    }
    setIsLoading(true);
    try {
      const result = await createRoom({
        name: formData.name.trim(),
        maxMembers: Number(formData.maxMembers),
      });
      const room = result?.data?.room;
      toast.success("Room created!");
      setOpen(false);
      if (onSuccess) onSuccess();
      window.location.href = `/workspace/room/${room._id}`;
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          error.message ||
          "Failed to create room",
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    // Backdrop
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm max-sm:p-3"
      onClick={() => setOpen(false)}
    >
      {/* Modal panel — stop click propagation so clicking inside doesn't close */}
      <div
        className="relative w-full max-w-md bg-card border border-border rounded-2xl p-8 shadow-2xl max-sm:max-h-[90dvh] max-sm:overflow-y-auto max-sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
        <button
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute top-4 right-4 text-subtle-foreground hover:text-foreground transition-colors"
        >
          <X size={18} />
        </button>

        <h2 className="text-xl font-bold text-foreground mb-6">Create a Room</h2>

        <form onSubmit={handleCreateRoom} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Room Name
            </label>
            <input
              type="text"
              maxLength={60}
              aria-label="Room name"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              placeholder="e.g. DSA Grind Squad"
              className="w-full px-4 py-2.5 bg-muted border border-input rounded-xl text-foreground placeholder-subtle-foreground outline-none focus:border-brand transition-colors"
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Max Members (2–10)
            </label>
            <input
              type="number"
              aria-label="Max members"
              min={2}
              max={10}
              value={formData.maxMembers}
              onChange={(e) =>
                setFormData({ ...formData, maxMembers: e.target.value })
              }
              className="w-full px-4 py-2.5 bg-muted border border-input rounded-xl text-foreground outline-none focus:border-brand transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="mt-2 w-full px-4 py-2.5 bg-primary hover:bg-primary-hover disabled:opacity-50 text-primary-foreground font-semibold rounded-xl transition-colors cursor-pointer"
          >
            {isLoading ? "Creating…" : "Create Room"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default CreateRoom;
