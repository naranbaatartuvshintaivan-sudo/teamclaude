import { NewProjectForm } from "@/components/NewProjectForm";

export default function NewProject() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <h1 className="font-serif text-3xl">Шинэ project</h1>
      <p className="mt-1 mb-8 text-sm text-muted">Нэр, instructions, repo өг. CEO agent бусдыг нь өөрөө зохицуулна.</p>
      <NewProjectForm />
    </div>
  );
}
