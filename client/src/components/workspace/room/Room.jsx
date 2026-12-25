import React, { useState, useEffect } from "react";
import { DoorOpen, Search, Plus } from "lucide-react";
import PageHeader from "../../PageHeader";
import CreateRoom from "./CreateRoom";
import JoinRoom from "./JoinRoom";
import { toast } from "react-hot-toast";
import { getRooms } from "../../../api/rooms.api.js";
import RoomsCard from "./RoomsCard.jsx";

function Room() {
  const [createOpen, setCreateOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [search, setSearch] = useState("");
  const shownRooms = rooms.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));

  const fetchRooms = async () => {
    setLoading(true);
    try {
      const result = await getRooms();
      setRooms(result.data?.rooms ?? []);
    } catch {
      toast.error("Failed to fetch rooms");
    }

    setLoading(false);
  };

  useEffect(() => {
    fetchRooms();
  }, []);

  return (
    <div className="flex flex-col gap-6 text-foreground">
      <PageHeader title="Rooms" text="Practise with friends: a shared leaderboard and your own contests." />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <span className="flex w-full max-w-sm items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm text-muted-foreground focus-within:border-brand">
          <Search className="size-[18px]" />
          <input
            type="text"
            placeholder="Search Your Rooms"
            aria-label="Search your rooms"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-w-0 flex-1 bg-transparent border-none outline-none text-foreground"
          />
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCreateOpen(true)}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors bg-primary text-primary-foreground hover:bg-primary-hover"
          >
            <Plus className="size-[18px]" />
            Create Room
          </button>
          <button
            onClick={() => setJoinOpen(true)}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors border border-border bg-card hover:border-input"
          >
            <DoorOpen className="size-[18px]" />
            Join Room
          </button>
        </span>
      </div>

      <CreateRoom open={createOpen} setOpen={setCreateOpen} onSuccess={fetchRooms} />
      <JoinRoom open={joinOpen} setOpen={setJoinOpen} onSuccess={fetchRooms} />

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {loading
          ? Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="panel animate-pulse"
              >
                <div className="h-5 bg-accent rounded w-1/2 mb-2"></div>
                <div className="h-4 bg-accent rounded w-1/4"></div>
              </div>
            ))
          : shownRooms.map((room) => <RoomsCard key={room._id} room={room} />)}
      </div>
      {!loading && !shownRooms.length && (
        <p className="panel py-16 text-center text-sm text-muted-foreground">
          {rooms.length ? "No room matches your search." : "You're not in any room yet. Create one or join with an invite code."}
        </p>
      )}
    </div>
  );
}

export default Room;
