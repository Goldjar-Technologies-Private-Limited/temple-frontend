export type LiveStream = {
  id: string;
  image: string;
  videoUrl: string;
};

export const liveDarshanStreams: LiveStream[] = [
  {
    id: "xVU2UDaFOfE",
    image: "/images/live-darshan-1.jpg",
    videoUrl:
      "https://www.youtube.com/watch?v=xVU2UDaFOfE&list=RDxVU2UDaFOfE&start_radio=1",
  },
  {
    id: "WTjZxav7naU",
    image: "/images/live-darshan-2.jpg",
    videoUrl:
      "https://www.youtube.com/watch?v=WTjZxav7naU&list=RDc441pyXlM4M&index=13",
  },
];

export const initialLiveChats: [string, string, string][] = [
  // ["🙏", "Jai Shree Krishna", "Ramesh Patel"],
  // ["🌸", "Radhe Radhe", "Meena Shah"],
  // ["🙏", "Jai Shrinathji", "Aarti Doshi"],
  // ["🌺", "Beautiful Darshan", "Pooja Mehta"],
];
