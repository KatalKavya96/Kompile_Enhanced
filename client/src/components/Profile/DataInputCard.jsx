import React from "react";

function DataInputCard({ logo, name, inputName, placeholder, link, value, onChange, onSubmit, showInput = true, buttonText = "Submit" }) {
  return (
    <>
      <form 
        onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
        className="panel flex items-center justify-between gap-6 w-full max-sm:flex-col max-sm:items-stretch"
      >
        <div className="flex items-center gap-3 min-w-[180px]">
          <img src={logo} alt={name} className="w-6 h-6 object-contain" />
          <span className="text-base font-semibold">{name}</span>
        </div>

        <div className="flex flex-col flex-1">
          <span className="text-muted-foreground text-sm mb-2">{link}</span>

          {showInput && (
            <input
              type="text"
              name={inputName ?? name.toLowerCase() + "username"}
              aria-label={`${name} username`}
              value={value}
              onChange={onChange}
              placeholder={placeholder}
              required
              className="bg-muted border border-input rounded-lg px-4 py-2 outline-none focus:border-input"
            />
          )}
        </div>

        <button
          type="submit"
          className="bg-muted hover:bg-accent border border-input px-4 py-2 rounded-lg text-sm font-medium transition self-end cursor-pointer"
        >
          {buttonText}
        </button>
      </form>
    </>
  );
}

export default DataInputCard;
