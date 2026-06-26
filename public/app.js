const postForm = async (url, form) => {
  const payload = Object.fromEntries(new FormData(form).entries());
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Request failed.");
  }

  return data;
};

const bindForm = (name, url, onSuccess) => {
  const form = document.querySelector(`[data-form="${name}"]`);
  if (!form) return;

  const responseTarget = document.querySelector("[data-response]");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    responseTarget.textContent = "Transmitting...";
    responseTarget.classList.remove("success");

    try {
      const data = await postForm(url, form);
      onSuccess(data, responseTarget);
    } catch (error) {
      responseTarget.textContent = error.message;
    }
  });
};

bindForm("initial-login", "/api/login", (data) => {
  window.location.href = data.redirect;
});

bindForm("stage2", "/api/stage2", (data, target) => {
  target.classList.add("success");
  target.textContent = `SHARD 3: ${data.shard}`;
});

bindForm("stage4", "/api/stage4", (data, target) => {
  target.classList.add("success");
  target.textContent = `SHARD 5: ${data.shard}`;
});

bindForm("final", "/api/final", (data, target) => {
  target.classList.add("success");
  target.textContent = "Shard sequence accepted. Opening invite channel...";
  window.location.href = data.redirect;
});
