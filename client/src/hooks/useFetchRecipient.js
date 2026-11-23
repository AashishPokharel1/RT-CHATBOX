import { useEffect, useState } from "react";
import { baseUrl, getRequest } from "../utils/services";

export const useFetchRecipientUser = (chat, user) => {
  const [recipientUser, setRecipientUser] = useState(null);

  const recipientId = chat?.members?.find((id) => id !== user?._id);

  useEffect(() => {
    let cancelled = false;

    setRecipientUser(null);

    if (!recipientId) return;

    const getUser = async () => {
      try {
        const response = await getRequest(
          `${baseUrl}/users/find/${recipientId}`,
        );

        if (cancelled) return;

        if (!response || response.error) {
          console.error("Error fetching recipient user");
          return;
        }

        setRecipientUser(response);
      } catch {
        if (!cancelled) {
          console.error("Unable to fetch recipient user");
        }
      }
    };

    getUser();

    return () => {
      cancelled = true;
    };
  }, [recipientId]);

  return { recipientUser };
};
