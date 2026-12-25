import SheetBack from "./SheetBack";
import SheetLoading from "./SheetLoading";
import React from "react";
import { useEffect, useState } from "react";
import { getSheetBySlug } from "../../../api/sheets.api.js";
import { toast } from "react-hot-toast";
import StriversA2Ztopics from "./StriversA2Ztopics";

function StriversA2ZSheet() {
  const [rawSheetData, setRawSheetData] = useState(null);
  const [error, setError] = useState(false);
  const [sheetData, setSheetData] = useState([]);

  useEffect(() => {
    if (!rawSheetData?.topics) return;

    const steps = rawSheetData.topics.filter((topic) => !topic.parentTopicId);

    const stepTree = steps.map((step) => ({
      ...step,
      subSteps: rawSheetData.topics.filter(
        (topic) => topic.parentTopicId === step._id,
      ),
    }));

    setSheetData(stepTree);
  }, [rawSheetData]);

  const fetchSheets = async () => {
    try {
      const res = await getSheetBySlug("strivers-a2z");
      setRawSheetData(res.data);
    } catch (error) {
      setError(true);
      toast.error(error.message);
    }
  };

  useEffect(() => {
    fetchSheets();
  }, []);

  if (error || !rawSheetData) {
    return (
      <>
        <SheetBack to="/workspace/sheets">Back to My Sheets</SheetBack>
        {error ? <p role="alert">Could not load this sheet.</p> : <SheetLoading />}
      </>
    );
  }

  return (
    <>
      <SheetBack to="/workspace/sheets">Back to My Sheets</SheetBack>
      <section className="mb-6">
        <div
          className="panel"
        >
          <h1 className="mb-2 text-3xl font-extrabold tracking-tight max-sm:text-2xl">
            Strivers A2Z DSA Sheet
          </h1>
          <p className="text-muted-foreground">
            This course is made for people who want to learn DSA from A to Z for
            free in a well-organized and structured manner. The lecture quality
            is better than what you get in paid courses, the only thing we don’t
            provide is doubt support, but trust me our YouTube video comments
            resolve that as well, we have a wonderful community of 250K+ people
            who engage in all of the videos.
          </p>
        </div>
      </section>
      <section>
        {sheetData.map((step) => (
          <StriversA2Ztopics step={step} key={step._id} />
        ))}
      </section>
    </>
  );
}

export default StriversA2ZSheet;
