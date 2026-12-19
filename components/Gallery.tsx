"use client";
import { useState } from "react";

export default function Gallery({ images, title }: { images: string[]; title: string }) {
  const [i, setI] = useState(0);
  if (!images?.length) return <div className="gallery"><div className="main" /></div>;
  return (
    <div className="gallery">
      <a href={images[i]} target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="main" src={images[i]} alt={title} />
      </a>
      {images.length > 1 && (
        <div className="thumbs">
          {images.map((src, n) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={src} src={src} alt="" className={n === i ? "sel" : ""} onClick={() => setI(n)} />
          ))}
        </div>
      )}
    </div>
  );
}
