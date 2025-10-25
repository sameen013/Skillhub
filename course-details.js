// **** IMPORTANT ****
// This URL is for local development in VS Code.
// Make sure it matches the port in your server.js (e.g., 3001)
const API_BASE_URL = 'http://localhost:3001';

// This object holds the lesson content for each course.
// In a real, large-scale app, this would also be in the database.
const COURSE_CONTENT = {
    '1': { // Corresponds to Course ID 1 (Graphic Design)
        steps: [
            { id: 1, title: 'Introduction to Graphic Design', videoUrl: 'https://www.youtube.com/embed/YqQx75OPRa0' },
            { id: 2, title: 'Getting Started with a Design Tool (Canva)', videoUrl: 'https://www.youtube.com/embed/un5_IIj_An4' },
            { id: 3, title: 'Real-World Project: Design a Social Media Post', videoUrl: 'https://www.youtube.com/embed/L_Qp2n3__MY' }
        ]
    },
    '2': { // Corresponds to Course ID 2 (Basic Computer Course)
        steps: [
            { id: 1, title: 'What is a Computer?', videoUrl: 'https://www.youtube.com/embed/7c0IrsAsoNY' },
            { id: 2, title: 'Hardware vs. Software', videoUrl: 'https://www.youtube.com/embed/31c5_2s0-wM' },
            { id: 3, title: 'Using an Operating System', videoUrl: 'https://www.youtube.com/embed/p2W237nN-Gg' }
        ]
    },
    '3': { // Corresponds to Course ID 3 (Art Design)
        steps: [
            { id: 1, title: 'The 7 Elements of Art', videoUrl: 'https://www.youtube.com/embed/Bvro3-_agkM' },
            { id: 2, title: 'Basic Color Theory', videoUrl: 'https://www.youtube.com/embed/AvgCKmrcz4E' }
        ]
    }
};

// 2. Global variable to hold course data for the YouTube API
let courseDataForPlayer;

// 3. This function is called automatically by the YouTube API script
function onYouTubeIframeAPIReady() {
    if (!courseDataForPlayer || !courseDataForPlayer.steps) return;

    courseDataForPlayer.steps.forEach(step => {
        // Get the unique video ID from the URL
        const videoId = step.videoUrl.split('embed/')[1].split('?')[0];

        // Create a new player for each step
        new YT.Player('player-step-' + step.id, {
            height: '100%',
            width: '100%',
            videoId: videoId,
            playerVars: { 'playsinline': 1 },
            events: {
                'onStateChange': (e) => onPlayerStateChange(e, step.id)
            }
        });
    });
}

// 4. This function listens for player state changes (e.g., video ended)
function onPlayerStateChange(event, stepId) {
    // Check if the video has ended
    if (event.data == YT.PlayerState.ENDED) {
        const button = document.querySelector('button[data-step-id="' + stepId + '"]');
        if (button) {
            // Check if this is the active lesson button (not one already completed)
            const stepElement = button.closest('.bg-white');
            if (!stepElement.classList.contains('step-completed')) {
                button.disabled = false; // <-- ENABLE THE BUTTON
                button.classList.remove('cursor-not-allowed');
                button.classList.add('hover:bg-green-700');
                button.textContent = 'Mark as Complete (Click Now)';
            }
        }
    }
}


document.addEventListener('DOMContentLoaded', async function () {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = 'login.html';
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const courseId = urlParams.get('id');

    if (!courseId) {
        document.querySelector('main').innerHTML = '<h1 class="text-2xl text-red-500">No course specified.</h1>';
        return;
    }

    // Fetch course details and progress from backend
    try {
        const response = await fetch(API_BASE_URL + '/api/course/' + courseId + '/details', {
            headers: { 'Authorization': 'Bearer ' + token }
        });
        if (!response.ok) throw new Error('Could not fetch course details. Are you enrolled?');
        
        const data = await response.json();
        
        // Get the video/lesson content from our COURSE_CONTENT object
        data.steps = COURSE_CONTENT[courseId]?.steps || [];
        
        // 5. Assign data to the global variable
        courseDataForPlayer = data; 
        
        populateCourseDetails(data);
        setupStepCompletion(data);

        // 6. Manually trigger the API ready function if it's already loaded
        if (window.YT && window.YT.Player) {
            onYouTubeIframeAPIReady();
        }

    } catch (error) {
        document.querySelector('main').innerHTML = '<h1 class="text-2xl text-red-500">Error: ' + error.message + '</h1>';
    }
});

function populateCourseDetails(data) {
    document.getElementById('course-title').textContent = data.course.name;
    const stepsContainer = document.getElementById('learning-steps');
    stepsContainer.innerHTML = ''; // Clear loading state

    if (data.steps.length === 0) {
        stepsContainer.innerHTML = '<p>Course content is coming soon.</p>';
        return;
    }

    data.steps.forEach(step => {
        const stepElement = document.createElement('div');
        stepElement.id = 'step-' + step.id;
        stepElement.className = 'bg-white p-6 rounded-lg shadow-md border-l-4 border-gray-300';
        
        stepElement.innerHTML = 
            '<h2 class="text-xl font-bold mb-3">' + step.title + '</h2>' +
            '<div class="aspect-w-16 aspect-h-9 mb-4">' +
                '<div id="player-step-' + step.id + '" class="rounded-md w-full h-64 md:h-96"></div>' +
            '</div>' +
            '<div>' +
                '<button data-step-id="' + step.id + '" class="complete-btn bg-gray-400 text-white px-4 py-2 rounded-full cursor-not-allowed" disabled>Mark as Complete</button>' +
            '</div>';
        stepsContainer.appendChild(stepElement);
    });
}

function setupStepCompletion(data) {
    const completeButtons = document.querySelectorAll('.complete-btn');
    const globalProgressBar = document.getElementById('global-progress');
    const certificate = document.getElementById('certificate');
    const certDate = document.getElementById('cert-date');
    
    // --- Certificate Download Button Logic ---
    const downloadButton = document.getElementById('download-cert');
    downloadButton.addEventListener('click', () => {
        const userName = localStorage.getItem('userName') || 'Valued Student';
        const courseName = data.course.name;
        const completionDate = new Date().toLocaleDateString();
        
        // This is the fixed certificate HTML string
        const certificateHTML = 
            '<html>' +
            '<head>' +
                '<title>Certificate of Completion</title>' +
                '<script src="https://cdn.tailwindcss.com"></script>' +
                '<style>' +
                    '@media print {' +
                        'body { ' +
                            '-webkit-print-color-adjust: exact; ' +
                            'print-color-adjust: exact; ' +
                        '}' +
                        '.no-print { display: none; }' +
                    '}' +
                '</style>' +
            '</head>' +
            '<body class="bg-gray-100 flex items-center justify-center min-h-screen">' +
                '<div class="w-full max-w-4xl mx-auto bg-white p-10 md:p-16 rounded-lg shadow-2xl border-4 border-blue-500"' +
                     'style="background-image: url(\'https://www.transparenttextures.com/patterns/subtle-white-feathers.png\');">' +
                    
                    '<div class="text-center">' +
                        '<h1 class="text-2xl font-bold text-gray-500 uppercase tracking-widest">Certificate of Completion</h1>' +
                        '<p class="text-lg text-gray-600 mt-8">This certificate is proudly presented to</p>' +
                        '<h2 class="text-5xl font-bold text-blue-600 my-8">' + userName + '</h2>' +
                        '<p class="text-lg text-gray-600">for successfully completing the course</p>' +
                        '<h3 class="text-3xl font-semibold text-gray-800 mt-4">' + courseName + '</h3>' +
                        '<p class="text-md text-gray-500 mt-12">Issued on: ' + completionDate + '</p>' +
                        '<p class="text-2xl font-bold text-gray-700 mt-10">SkillHub NG</p>' +
                    '</div>' +
                    '<button onclick="window.print()" ' +
                            'class="no-print mt-12 w-full bg-blue-500 text-white py-3 rounded-lg hover:bg-blue-600 text-lg font-semibold">' +
                        'Print or Save as PDF' +
                    '</button>' +
                '</div>' +
            '</body>' +
            '</html>';

        const newWindow = window.open('', '_blank');
        newWindow.document.write(certificateHTML);
        newWindow.document.close();
    });
    // --- END OF Certificate Logic ---


    const totalSteps = data.steps.length;
    if (totalSteps === 0) return; // No steps, nothing to set up

    let currentProgress = data.enrollment.progress; // Comes from backend
    let completedSteps = Math.floor((currentProgress / 100) * totalSteps);

    function updateUI() {
        // Calculate progress percentage
        const progressPercentage = totalSteps > 0 ? (completedSteps / totalSteps) * 100 : 0;
        globalProgressBar.style.width = progressPercentage + '%';
        
        completeButtons.forEach((button, index) => {
            const stepElement = button.closest('.bg-white');
            if (index < completedSteps) {
                button.textContent = 'Completed!';
                button.disabled = true;
                stepElement.classList.add('step-completed');
                stepElement.classList.remove('border-gray-300', 'border-blue-500');
                stepElement.classList.add('border-green-500');
            } else if (index === completedSteps) { // This is the next active step
                button.disabled = true; // <-- STILL DISABLED (until video ends)
                button.classList.remove('bg-gray-400');
                button.classList.add('bg-green-500'); // <-- Green to show it's active
                button.textContent = 'Watch Video to Enable';
                stepElement.classList.remove('border-gray-300');
                stepElement.classList.add('border-blue-500');
            } else { // Future steps
                button.disabled = true;
                button.classList.add('bg-gray-400', 'cursor-not-allowed');
                stepElement.classList.add('border-gray-300');
            }
        });

        // **This is the logic you asked for:**
        // Show certificate *only if* progress is 80% or more
        if (progressPercentage >= 80) {
            certificate.classList.remove('hidden');
            certDate.textContent = new Date().toLocaleDateString();
        } else {
            certificate.classList.add('hidden');
        }
    }

    completeButtons.forEach(button => {
        button.addEventListener('click', async function () {
            if (this.disabled) return;

            completedSteps++;
            const newProgress = Math.round((completedSteps / totalSteps) * 100);
            
            // --- Send progress update to backend ---
            const token = localStorage.getItem('token');
            const urlParams = new URLSearchParams(window.location.search);
            const courseId = urlParams.get('id');

            try {
                await fetch(API_BASE_URL + '/api/course/' + courseId + '/progress', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': 'Bearer ' + token
                    },
                    body: JSON.stringify({ progress: newProgress })
                });
                // Update UI after successful backend update
                updateUI();
            } catch (error) {
                 console.error("Failed to update progress:", error);
                 completedSteps--; // Revert if backend call fails
            }
        });
    });

    // Initial UI setup
    updateUI();
}
