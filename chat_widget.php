<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css"
      integrity="sha384-8b0dcea1312b09824907d9826bc2cd4b685bb10eccdc2d04a48b0efc7e7e1060243c673aae4f95f22d38a16fcae71ab4"
      crossorigin="anonymous" referrerpolicy="no-referrer">
<style>
    /* Floating Button */
    #chat-toggle-btn {
        position: fixed;
        bottom: 20px;
        right: 20px;
        width: 60px;
        height: 60px;
        background: #007bff;
        color: white;
        border-radius: 50%;
        display: flex;
        justify-content: center;
        align-items: center;
        font-size: 28px;
        cursor: pointer;
        box-shadow: 0px 4px 10px rgba(0,0,0,0.3);
        z-index: 10000;
        border: none;
        transition: transform 0.3s ease;
        animation: bounceBtn 3s infinite;
    }
    
    @keyframes bounceBtn {
        0%, 20%, 50%, 80%, 100% { transform: translateY(0); }
        40% { transform: translateY(-10px); }
        60% { transform: translateY(-5px); }
    }

    #chat-toggle-btn:hover {
        animation: none;
        transform: scale(1.1);
        background: #0056b3;
    }

    /* Design para mu-float ang chatbox sa bottom-right */
    #chat-container {
        display: none; /* Naka-hide by default */
        position: fixed;
        bottom: 90px; /* Gipataas gamay para di matabonan ang button */
        right: 20px;
        width: 290px;
        max-width: 90vw;
        background: var(--surface, #fff);
        color: var(--text, #1e293b);
        border: 1px solid var(--border, #ccc);
        box-shadow: var(--shadow, 0px 4px 8px rgba(0,0,0,0.2));
        border-radius: 10px;
        z-index: 9999; /* Para naa siya sa ibabaw sa tanan elements */
        font-family: sans-serif;
    }
    .chat-header {
        background: #007bff;
        color: white;
        padding: 10px;
        border-top-left-radius: 10px;
        border-top-right-radius: 10px;
        font-weight: bold;
        display: flex;
        justify-content: space-between;
        align-items: center;
        cursor: grab;
        user-select: none;
    }
    .chat-header:active { cursor: grabbing; }
    .close-chat { cursor: pointer; font-size: 18px; min-width: 32px; min-height: 32px; text-align: center; }
    .close-chat:hover { color: #ffcccc; }
    #chatbox {
        height: 220px;
        overflow-y: scroll;
        padding: 10px;
        background: var(--surface-2, #f9f9f9);
        font-size: 13px;
        scrollbar-width: thin;
    }
    
    /* --- Message Layouts ug Avatar Logo --- */
    .msg-wrapper { display: flex; margin-bottom: 12px; clear: both; width: 100%; box-sizing: border-box; }
    .msg-wrapper.bot { justify-content: flex-start; align-items: flex-end; }
    .msg-wrapper.user { justify-content: flex-end; }
    
    .bot-avatar { width: 28px; height: 28px; border-radius: 50%; margin-right: 8px; border: 1px solid var(--border, #ccc); background: var(--surface, #fff); object-fit: contain; flex-shrink: 0; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    
    .bot-msg { text-align: left; color: var(--text, #1e293b); background: var(--surface-3, #e2e8f0); padding: 8px 12px; border-radius: 15px; border-bottom-left-radius: 3px; max-width: 80%; line-height: 1.4; }
    .user-msg { text-align: right; color: #fff; background: #007bff; padding: 8px 12px; border-radius: 15px; border-bottom-right-radius: 3px; max-width: 80%; line-height: 1.4; }
    
    /* --- Typing Indicator Animation --- */
    .typing-indicator { display: none; padding: 10px 14px; background: var(--surface-3, #e2e8f0); border-radius: 15px; border-bottom-left-radius: 3px; width: fit-content; }
    .typing-indicator .dot { display: inline-block; width: 5px; height: 5px; background: var(--text-muted, #64748b); border-radius: 50%; margin: 0 2px; animation: bounceDot 1.4s infinite ease-in-out both; }
    .typing-indicator .dot:nth-child(1) { animation-delay: -0.32s; }
    .typing-indicator .dot:nth-child(2) { animation-delay: -0.16s; }
    @keyframes bounceDot { 0%, 80%, 100% { transform: scale(0); } 40% { transform: scale(1); } }

    .chat-suggestions {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        padding: 5px 10px;
        background: var(--surface-2, #f9f9f9);
        border-top: 1px solid var(--border, #ccc);
    }
    .suggestion-chip {
        background: var(--surface-3, #e2e8f0);
        color: var(--text, #1e293b);
        font-size: 11px;
        padding: 6px 10px;
        border-radius: 15px;
        cursor: pointer;
        transition: 0.2s;
        border: none;
    }
    .suggestion-chip:hover {
        background: var(--border-strong, #cbd5e1);
    }
    .chat-input-area {
        display: flex;
        padding: 8px;
        border-top: 1px solid var(--border, #eee);
        background: var(--surface, #fff);
    }
    #data { flex: 1; padding: 6px; border: 1px solid var(--border, #ccc); border-radius: 5px; outline: none; font-size: 13px; background: var(--surface, #fff); color: var(--text, #1e293b); min-height: 40px; }
    #send-btn { background: #007bff; color: white; border: none; padding: 5px 12px; margin-left: 5px; cursor: pointer; border-radius: 3px; min-height: 40px; font-weight: 600; }
</style>

<button id="chat-toggle-btn" aria-label="Open support chat">
    <i class="fa-solid fa-headset" aria-hidden="true"></i>
</button>

<div id="chat-container">
    <div class="chat-header">
        <span style="display: flex; align-items: center; gap: 8px;">
            <img src="https://cdn-icons-png.flaticon.com/512/4712/4712027.png" style="width: 22px; height: 22px; border-radius: 50%; background: white; padding: 2px;">
            Support Bot
        </span>
        <span class="close-chat" id="close-chat-btn"><i class="fa-solid fa-xmark"></i></span>
    </div>
    <div id="chatbox">
        <div class="msg-wrapper bot">
            <img src="https://cdn-icons-png.flaticon.com/512/4712/4712027.png" class="bot-avatar">
            <div class="bot-msg"><b>Bot:</b> Hello! How can I help you with the system today?</div>
        </div>
        <!-- Typing Indicator Container (Gitago By Default) -->
        <div class="msg-wrapper bot" id="typing-indicator-container" style="display: none;">
            <img src="https://cdn-icons-png.flaticon.com/512/4712/4712027.png" class="bot-avatar">
            <div class="typing-indicator" id="typing-indicator">
                <span class="dot"></span><span class="dot"></span><span class="dot"></span>
            </div>
        </div>
    </div>
    <div class="chat-suggestions">
        <span class="suggestion-chip">Reset Password</span>
        <span class="suggestion-chip">Print Report</span>
        <span class="suggestion-chip">Export Records</span>
        <span class="suggestion-chip">Add Student</span>
    </div>
    <div class="chat-input-area">
        <input type="text" id="data" placeholder="Type here..." aria-label="Type your message" required>
        <button id="send-btn">Send</button>
    </div>
</div>

<script src="https://code.jquery.com/jquery-3.6.0.min.js"
        integrity="sha384-bed5d131ede61826ce798ee5df468883c1fda7719d7927b820594fe86f0931aee8ee55ef9f3dc614accfc7325d3df18a"
        crossorigin="anonymous" referrerpolicy="no-referrer"></script>

<script>
    // --- DRAGGABLE CHATBOX LOGIC ---
    const chatContainer = document.getElementById("chat-container");
    const chatHeader = document.querySelector(".chat-header");
    let isDragging = false;
    let offsetX, offsetY;

    function startDrag(e) {
        if(e.target.closest('.close-chat')) return; // Dili i-drag kung ang X button gi click
        isDragging = true;
        let clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
        let clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;
        
        offsetX = clientX - chatContainer.getBoundingClientRect().left;
        offsetY = clientY - chatContainer.getBoundingClientRect().top;
    }

    function doDrag(e) {
        if (!isDragging) return;
        e.preventDefault(); // Prevent page scrolling during drag on mobile
        
        let clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
        let clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;

        let newX = clientX - offsetX;
        let newY = clientY - offsetY;

        // Screen Boundaries (Aron dili molabay sa gawas sa screen)
        if (newX < 0) newX = 0;
        if (newY < 0) newY = 0;
        if (newX + chatContainer.offsetWidth > window.innerWidth) newX = window.innerWidth - chatContainer.offsetWidth;
        if (newY + chatContainer.offsetHeight > window.innerHeight) newY = window.innerHeight - chatContainer.offsetHeight;

        chatContainer.style.left = `${newX}px`;
        chatContainer.style.top = `${newY}px`;
        chatContainer.style.bottom = 'auto'; // Tangtangon ang default positioning
        chatContainer.style.right = 'auto';
    }

    function stopDrag() {
        isDragging = false;
    }

    // Desktop Events
    chatHeader.addEventListener('mousedown', startDrag);
    document.addEventListener('mousemove', doDrag);
    document.addEventListener('mouseup', stopDrag);

    // Mobile / Touch Events
    chatHeader.addEventListener('touchstart', startDrag, {passive: false});
    document.addEventListener('touchmove', doDrag, {passive: false});
    document.addEventListener('touchend', stopDrag);


    // --- CHAT LOGIC ---
    $(document).ready(function(){
        // Toggle chatbox kung i-click ang floating button
        $("#chat-toggle-btn").click(function(){
            $("#chat-container").fadeToggle("fast");
            $("#data").focus(); // Focus dayon sa input para maka-type ang user
        });
        
        // I-close ang chatbox kung i-click ang X button
        $("#close-chat-btn").click(function(){
            $("#chat-container").fadeOut("fast", function() {
                // Papason ang history sa chat inig close, ibalik ang default bot greeting
                $("#chatbox").html('<div class="bot-msg"><b>Bot:</b> Hello! How can I help you with the system today?</div>');
            });
        });

        // Ma-trigger ang send button kung i-press ang "Enter" key
        $("#data").keypress(function(e) {
            if(e.which == 13) {
                $("#send-btn").click();
            }
        });

        // Click event para sa mga suggestion chips
        $(".suggestion-chip").click(function(){
            $("#data").val($(this).text()); // Ibutang ang text sa input
            $("#send-btn").click(); // I-trigger ang send button
        });

        $("#send-btn").on("click", function(){
            $value = $("#data").val();
            if($value.trim() === "") return; // Dili mu-send kung walay text

            $msg = '<div class="msg-wrapper user"><div class="user-msg">' + $value + '</div></div>';
            // I-insert ang user message sa ibabaw sa typing indicator
            $($msg).insertBefore("#typing-indicator-container");
            $("#data").val(''); 

            // Ipakita ang "Typing..." effect dayun scroll paubos
            $("#typing-indicator-container").show();
            $("#typing-indicator").css("display", "inline-block");
            $("#chatbox").scrollTop($("#chatbox")[0].scrollHeight);

            // Magbutang og gamay nga delay (600ms) para realistic nga nag type ang bot una mo-reply
            setTimeout(function() {
                $.ajax({
                    url: 'bot.php',
                    type: 'POST',
                    data: 'text='+$value,
                    success: function(result){
                        $("#typing-indicator-container").hide(); // Itago balik ang typing
                        $replay = '<div class="msg-wrapper bot"><img src="https://cdn-icons-png.flaticon.com/512/4712/4712027.png" class="bot-avatar"><div class="bot-msg"><b>Bot:</b> ' + result + '</div></div>';
                        $($replay).insertBefore("#typing-indicator-container");
                        $("#chatbox").scrollTop($("#chatbox")[0].scrollHeight);
                    }
                });
            }, 600);
        });
    });
</script>