import Button from "../../components/ui/Button.jsx";
import Modal from "../../components/ui/Modal.jsx";
import { PlusIcon } from "../../components/ui/Icons.jsx";
import { Chip, Field, inputCls, labelCls } from "./StudioParts.jsx";
import { makeSubjectCode } from "./questionForm.js";

const CHAPTER_TERM_CHIPS = [
  { value: "", label: "None" },
  { value: "SEM_1", label: "Sem 1" },
  { value: "SEM_2", label: "Sem 2" },
  { value: "SEM_3", label: "Sem 3" },
  { value: "SEM_4", label: "Sem 4" },
];

/**
 * Popup Modals for creating a new Subject, Chapter, or Topic inline.
 */
export default function CatalogueModals({
  subjects,
  subjectId,
  activeChapter,
  // Subject modal
  subjectModalOpen,
  setSubjectModalOpen,
  newSubName,
  setNewSubName,
  newSubCode,
  setNewSubCode,
  creatingSub,
  onCreateSubject,
  // Chapter modal
  chapterModalOpen,
  setChapterModalOpen,
  newChapTitle,
  setNewChapTitle,
  newChapClass,
  setNewChapClass,
  newChapTerm,
  setNewChapTerm,
  creatingChap,
  onCreateChapter,
  // Topic modal
  topicModalOpen,
  setTopicModalOpen,
  newTopicTitle,
  setNewTopicTitle,
  creatingTopic,
  onCreateTopic,
}) {
  return (
    <>
      {/* Add Subject */}
      <Modal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        title="Add New Subject"
        icon={PlusIcon}
        footer={
          <>
            <Button variant="outline" onClick={() => setSubjectModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-subject-form"
              variant="navy"
              loading={creatingSub}
              loadingText="Adding..."
            >
              Add Subject
            </Button>
          </>
        }
      >
        <form id="add-subject-form" onSubmit={onCreateSubject} className="space-y-4">
          <Field label="Subject Name">
            <input
              type="text"
              required
              minLength={2}
              value={newSubName}
              onChange={(e) => {
                setNewSubName(e.target.value);
                setNewSubCode(makeSubjectCode(e.target.value));
              }}
              placeholder="e.g. Statistics"
              className={inputCls}
            />
          </Field>
          <Field label="Subject Code" hint="Auto-generated uppercase code — edit if needed.">
            <input
              type="text"
              required
              minLength={2}
              maxLength={20}
              value={newSubCode}
              onChange={(e) =>
                setNewSubCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))
              }
              placeholder="STAT"
              className={`${inputCls} font-mono uppercase`}
            />
          </Field>
        </form>
      </Modal>

      {/* Add Chapter */}
      <Modal
        open={chapterModalOpen}
        onClose={() => setChapterModalOpen(false)}
        title="Add New Chapter"
        subtitle={subjects.find((s) => s._id === subjectId)?.name || ""}
        icon={PlusIcon}
        footer={
          <>
            <Button variant="outline" onClick={() => setChapterModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-chapter-form"
              variant="navy"
              loading={creatingChap}
              loadingText="Adding..."
            >
              Add Chapter
            </Button>
          </>
        }
      >
        <form id="add-chapter-form" onSubmit={onCreateChapter} className="space-y-4">
          <Field label="Chapter Title">
            <input
              type="text"
              required
              minLength={2}
              value={newChapTitle}
              onChange={(e) => setNewChapTitle(e.target.value)}
              placeholder="e.g. Electromagnetic Waves"
              className={inputCls}
            />
          </Field>
          <div>
            <p className={labelCls}>Class</p>
            <div className="flex gap-2">
              {["11", "12"].map((c) => (
                <Chip
                  key={c}
                  active={newChapClass === c}
                  onClick={() => setNewChapClass(c)}
                  className="flex-1 py-2.5 text-sm"
                >
                  Class {c}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p className={labelCls}>Semester (Optional)</p>
            <div className="flex flex-wrap gap-2">
              {CHAPTER_TERM_CHIPS.map((t) => (
                <Chip
                  key={t.value || "none"}
                  active={newChapTerm === t.value}
                  onClick={() => setNewChapTerm(t.value)}
                >
                  {t.label}
                </Chip>
              ))}
            </div>
          </div>
        </form>
      </Modal>

      {/* Add Topic */}
      <Modal
        open={topicModalOpen}
        onClose={() => setTopicModalOpen(false)}
        title="Add New Topic"
        subtitle={activeChapter?.title || ""}
        icon={PlusIcon}
        footer={
          <>
            <Button variant="outline" onClick={() => setTopicModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-topic-form"
              variant="navy"
              loading={creatingTopic}
              loadingText="Adding..."
            >
              Add Topic
            </Button>
          </>
        }
      >
        <form id="add-topic-form" onSubmit={onCreateTopic}>
          <Field label="Topic Title">
            <input
              type="text"
              required
              minLength={2}
              value={newTopicTitle}
              onChange={(e) => setNewTopicTitle(e.target.value)}
              placeholder="e.g. Gauss's Law in Dielectrics"
              className={inputCls}
            />
          </Field>
        </form>
      </Modal>
    </>
  );
}
