import SheetBack from "./SheetBack";
import SheetLoading from "./SheetLoading";
import React from "react";
import LoveBabbarTopicCard from "./loveBabbartopicCard.jsx";
import { useEffect, useState } from "react";
import { getSheetBySlug } from "../../../api/sheets.api.js";
import { toast } from "react-hot-toast";
export default function LoveBabbarSheet() {
  const [sheets, setSheets] = useState(null);
  const [error, setError] = useState(false);

  const fetchSheets = async () => {
    try {
      const res = await getSheetBySlug("love-babbar-450");
      setSheets(res.data);
    } catch (error) {
      setError(true);
      toast.error(error.message);
    }
  };

  useEffect(() => {
    fetchSheets();
  }, []);

  const slugify = (str) =>
    str
      ? str
          .toLowerCase()
          .trim()
          .replace(/&/g, "and")
          .replace(/[^\w\s-]/g, "")
          .replace(/\s+/g, "-")
      : "";

  if (error || !sheets) {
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
      <section>
        <div
          className="panel"
        >
          <h1 className="mb-2 text-3xl font-extrabold tracking-tight max-sm:text-2xl">
            Love Babbar Sheet
          </h1>
          <p className="text-muted-foreground">
            The DSA sheet by Love Babbar is designed to cover almost every
            concept in Data Structures and Algorithms. It is an excellent
            resource for mastering DSA, succeeding in technical interviews at
            companies like Amazon, Microsoft, and Google, and improving
            programming skills in languages such as C++, Java, or Python. We
            acknowledge and appreciate Love Babbar's efforts in creating this
            detailed guide for the developer community.
          </p>
        </div>
      </section>
      <section className="mt-6 flex flex-col gap-4">
        {sheets?.topics?.map((obj, index) => (
          <LoveBabbarTopicCard
            key={index}
            topic={obj.name}
            totalQuestions={obj.totalCount}
            completedQuestions={obj.solvedCount}
            route={slugify(obj.name)}
            questions={obj.questions}
          />
        ))}
      </section>
    </>
  );
}
