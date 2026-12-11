import html2canvas from 'html2canvas'
import jsPDF from 'jspdf'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import '../css/results.css'
import Map from '../components/Map'
import { extractLocations } from '../services/locations.mjs'
import { getAccountTrip, saveAccountTrip } from '../services/account'
import { initEngine, generateItinerary, isWebGPUSupported } from '../services/webllm'
import { loadQuiz, saveItinerary, tripForAccount } from '../services/store'

const Results = () => {
  const { quizId } = useParams()
  const [searchParams] = useSearchParams()
  const accountSource = searchParams.get('source') === 'account'
  const [response, setResponse] = useState(null)
  const [accountTrip, setAccountTrip] = useState(null)
  const contentRef = useRef(null)
  const locations = useMemo(() => extractLocations(response || ''), [response])
  const [selectedPlace, setSelectedPlace] = useState(null)
  const [saveStatus, setSaveStatus] = useState('')
  const [saving, setSaving] = useState(false)
  const [loadingModel, setLoadingModel] = useState(false)
  const [modelProgress, setModelProgress] = useState('')
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState(null)
  const [webgpuSupported, setWebgpuSupported] = useState(true)
  const generationStarted = useRef(false)

  useEffect(() => {
    if (quizId) {
      const run = async () => {
        let data
        try {
          data = accountSource ? null : loadQuiz(quizId)
          if (!data) {
            data = await getAccountTrip(quizId)
            setAccountTrip(data)
          }
        }
        catch (error) { setError(error.message); return }
        if (!data) {
          setError('This itinerary was created in another browser or has been cleared. Take the quiz to make a new one.')
        } else {
          if (data.itinerary) {
            setResponse(data.itinerary)
          } else if (!generationStarted.current) {
            generationStarted.current = true

            if (!isWebGPUSupported()) {
              setWebgpuSupported(false)
              return
            }

            try {
              setLoadingModel(true)
              await initEngine((report) => {
                setModelProgress(report.text || '')
              })
              setLoadingModel(false)

              setGenerating(true)
              const itinerary = await generateItinerary(data)
              setGenerating(false)

              setResponse(itinerary)
              saveItinerary(quizId, itinerary)
            } catch (err) {
              console.error('Generation error:', err)
              setError(err.message || 'Failed to generate itinerary')
              setLoadingModel(false)
              setGenerating(false)
            }
          }
        }
      }
      run()
    }
  }, [quizId, accountSource])

  const saveAsPDF = () => {
    html2canvas(contentRef.current).then((canvas) => {
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('p', 'mm', 'a4')
      const imgProps = pdf.getImageProperties(imgData)
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight)
      pdf.save('itinerary.pdf')
    })
  }

  const saveToAccount = async () => {
    setSaving(true)
    setSaveStatus('')
    try {
      await saveAccountTrip(quizId, tripForAccount(quizId, response, accountTrip))
      setSaveStatus('Saved to your account.')
    } catch (error) {
      setSaveStatus(error.message)
    } finally { setSaving(false) }
  }

  const renderLoading = () => {
    if (!webgpuSupported) {
      return (
        <div className="webgpu-fallback">
          <h2>WebGPU Not Supported</h2>
          <p>Your browser does not support WebGPU, which is needed to run the AI model.</p>
          <p>Please try one of these browsers:</p>
          <ul>
            <li>Google Chrome 113+</li>
            <li>Microsoft Edge 113+</li>
            <li>Chrome on Android</li>
          </ul>
        </div>
      )
    }

    if (error) {
      return (
        <div className="generation-error">
          <h2>Something went wrong</h2>
          <p>{error}</p>
          <button className="button" onClick={() => window.location.reload()}>
            Try Again
          </button>
        </div>
      )
    }

    if (loadingModel) {
      return (
        <div className="model-loading">
          <div className="spinner"></div>
          <h2>Downloading AI Model</h2>
          <p className="model-progress">{modelProgress}</p>
          <p className="model-hint">
            First visit downloads about 2.4 GB (about 1.1 GB on smaller GPUs). It is cached for future visits.
          </p>
        </div>
      )
    }

    if (generating) {
      return (
        <div className="generating">
          <div className="spinner"></div>
          <h2>Generating Your Itinerary</h2>
          <p>The AI is crafting your personalized travel plan...</p>
        </div>
      )
    }

    return (
      <div className="loading-spinner">
        <div className="spinner"></div>
        <div>Loading itinerary...</div>
      </div>
    )
  }

  return (
    <div className="container" ref={contentRef}>
      <div className="content-wrapper">
        <div className="content">
          <div className="header">
            <img
              loading="lazy"
              srcSet="https://cdn.builder.io/api/v1/image/assets/TEMP/18c1060fdb7de4a2128a3e5d304fea376e03e36e1f38556ee5a3fa91aae67d3d?apiKey=95bdd6893dbc47d0ac51c502bd26afe2&width=2000 2000w"
              className="logo"
              alt="Logo"
            />
            <Link to="/" className="title-link">
              Itinerator
            </Link>
          </div>
          <div className="results-container">
            <div className="results-header">
              <h1>Generated Itinerary</h1>
            </div>
            {response ? (
              <div className="itinerary">
                <ReactMarkdown>{response}</ReactMarkdown>
                <Map locations={locations} onSelect={setSelectedPlace} />
                {selectedPlace && <p><a href={`https://www.openstreetmap.org/?mlat=${selectedPlace.latitude}&mlon=${selectedPlace.longitude}#map=15/${selectedPlace.latitude}/${selectedPlace.longitude}`} target="_blank" rel="noreferrer">{selectedPlace.title} on OpenStreetMap</a></p>}
                <p>AI-generated coordinates may be inaccurate. Verify locations before traveling.</p>
                <div className="actions">
                  <button className="button" onClick={saveAsPDF}>
                    Save as PDF
                  </button>
                  <button className="button" onClick={saveToAccount} disabled={saving}>
                    {saving ? 'Saving…' : 'Save to account'}
                  </button>
                  <Link className="button" to="/dashboard">My itineraries</Link>
                  <Link className="button" to="/login">Sign in</Link>
                </div>
                {saveStatus && <p role="status">{saveStatus}</p>}
                <div className="donate-link">
                  <a
                    href="https://ko-fi.com/ariaxhan"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Support this project
                  </a>
                </div>
              </div>
            ) : (
              renderLoading()
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default Results

